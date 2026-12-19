-- ============================================
-- Guest claims need the pod owner's approval
-- ============================================
--
-- Before: opening a guest's invite link signed in and tapping "This is me"
-- moved the guest's games onto the account at once (claim_pod_player). Anyone
-- who opened the link by mistake could take over the guest.
--
-- Now:
--   * request_pod_player_claim(token) records a pending request and notifies
--     the pod owner. The pod owner claiming a guest themselves is applied at
--     once, since they would approve it anyway.
--   * decide_pod_player_claim(request, approve) lets the pod owner approve
--     (the claim runs, as before, for the requester) or decline. The
--     requester is told either way.
--   * add_pod_guest(pod, name, commander) lets a pod member add a guest from
--     the members page, without logging a game.
--   * get_pod_player_invite also returns the caller's request status and
--     whether they own the pod, for the invite page.
--   * claim_pod_player(token) is dropped; its body lives on as the internal
--     _claim_pod_player(pod_player, user).

-- ------------------------------------------------------------------
-- 1. Requests
-- ------------------------------------------------------------------
DO $$ BEGIN
  CREATE TYPE pod_player_claim_status AS ENUM ('pending', 'approved', 'declined');
EXCEPTION
  WHEN duplicate_object THEN NULL;
END $$;

CREATE TABLE IF NOT EXISTS pod_player_claim_requests (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  pod_player_id uuid NOT NULL REFERENCES pod_players(id) ON DELETE CASCADE,
  collection_id uuid NOT NULL REFERENCES collections(id) ON DELETE CASCADE,
  requester_id  uuid NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  status        pod_player_claim_status NOT NULL DEFAULT 'pending',
  created_at    timestamptz NOT NULL DEFAULT now(),
  decided_at    timestamptz,
  decided_by    uuid REFERENCES profiles(id) ON DELETE SET NULL
);

-- One open request per person per guest.
CREATE UNIQUE INDEX IF NOT EXISTS pod_player_claim_requests_pending_key
  ON pod_player_claim_requests (pod_player_id, requester_id)
  WHERE status = 'pending';

CREATE INDEX IF NOT EXISTS idx_pod_player_claim_requests_collection
  ON pod_player_claim_requests (collection_id) WHERE status = 'pending';

COMMENT ON TABLE pod_player_claim_requests IS
  'Someone asking to be a guest pod player, from the guest''s invite link. The pod owner approves or declines. Written only by request_pod_player_claim() and decide_pod_player_claim().';

ALTER TABLE pod_player_claim_requests ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Requester and pod owner can view claim requests" ON pod_player_claim_requests;
CREATE POLICY "Requester and pod owner can view claim requests"
  ON pod_player_claim_requests FOR SELECT
  TO authenticated
  USING (
    requester_id = auth.uid()
    OR is_collection_owner(collection_id, auth.uid())
  );

REVOKE ALL ON pod_player_claim_requests FROM anon;
REVOKE INSERT, UPDATE, DELETE ON pod_player_claim_requests FROM authenticated;
GRANT SELECT ON pod_player_claim_requests TO authenticated;

-- ------------------------------------------------------------------
-- 2. The claim itself, for a given user (was claim_pod_player)
-- ------------------------------------------------------------------
DROP FUNCTION IF EXISTS claim_pod_player(text);

-- Attach p_uid to the guest p_pod_player_id: every match the guest sat in
-- moves to the account, the guest's commanders become decks (reusing a deck
-- with the same commander), and p_uid joins the pod. If p_uid already plays
-- in the pod, the guest's matches move onto that player and the guest row
-- goes away. Returns the pod id. Callers check who may do this.
CREATE OR REPLACE FUNCTION _claim_pod_player(p_pod_player_id uuid, p_uid uuid)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $function$
DECLARE
  v_uid uuid := p_uid;
  v_player pod_players;
  v_existing uuid;
  v_target uuid;
  v_name text;
  v_deck uuid;
BEGIN
  SELECT * INTO v_player FROM pod_players WHERE id = p_pod_player_id FOR UPDATE;

  IF v_player.id IS NULL THEN
    RAISE EXCEPTION 'This guest is no longer in the pod.';
  END IF;
  IF v_player.user_id IS NOT NULL OR v_player.claimed_at IS NOT NULL THEN
    RAISE EXCEPTION 'This player has already been claimed.';
  END IF;

  -- One account can't sit in two seats of the same match.
  IF EXISTS (
    SELECT 1
    FROM match_participants g
    JOIN match_participants me ON me.match_id = g.match_id AND me.user_id = v_uid
    WHERE g.pod_player_id = v_player.id
  ) THEN
    RAISE EXCEPTION '% and this account both played in one of these games, so they can''t be merged.', v_player.display_name;
  END IF;

  PERFORM set_config('app.pod_player_claim', 'on', true);

  SELECT id INTO v_existing FROM pod_players
  WHERE collection_id = v_player.collection_id AND user_id = v_uid;

  IF v_existing IS NULL THEN
    UPDATE pod_players
    SET user_id = v_uid, claimed_at = now()
    WHERE id = v_player.id;
    v_target := v_player.id;
  ELSE
    v_target := v_existing;
  END IF;

  -- Guest commanders become decks.
  FOR v_name IN
    SELECT DISTINCT btrim(mp.guest_commander_name)
    FROM match_participants mp
    WHERE mp.pod_player_id = v_player.id
      AND nullif(btrim(mp.guest_commander_name), '') IS NOT NULL
    UNION
    SELECT btrim(v_player.default_commander_name)
    WHERE nullif(btrim(v_player.default_commander_name), '') IS NOT NULL
  LOOP
    SELECT id INTO v_deck FROM decks
    WHERE owner_id = v_uid AND is_active AND lower(btrim(commander_name)) = lower(v_name)
    ORDER BY created_at
    LIMIT 1;

    IF v_deck IS NULL THEN
      INSERT INTO decks (owner_id, commander_name, deck_name, color_identity, bracket)
      VALUES (v_uid, v_name, v_name, '{}', 2)
      RETURNING id INTO v_deck;
    END IF;

    UPDATE match_participants
    SET deck_id = v_deck
    WHERE pod_player_id = v_player.id
      AND deck_id IS NULL
      AND lower(btrim(guest_commander_name)) = lower(v_name);
  END LOOP;

  -- Attach the account to every slot the guest sat in. The pod player
  -- trigger links each slot to v_target; the ratings triggers replay the pod.
  UPDATE match_participants
  SET user_id = v_uid,
      placeholder_name = NULL,
      participant_status = 'confirmed',
      confirmed_at = coalesce(confirmed_at, now())
  WHERE pod_player_id = v_player.id;

  IF v_existing IS NOT NULL THEN
    DELETE FROM pod_players WHERE id = v_player.id;
  END IF;

  DELETE FROM pod_player_invites WHERE pod_player_id = v_player.id;

  INSERT INTO collection_members (collection_id, user_id, role)
  VALUES (v_player.collection_id, v_uid, 'member')
  ON CONFLICT (collection_id, user_id) DO NOTHING;

  RETURN v_player.collection_id;
END;
$function$;


-- ------------------------------------------------------------------
-- 3. Asking to claim a guest
-- ------------------------------------------------------------------

-- From the guest's invite link. Records a pending request and tells the pod
-- owner; returns 'pending'. The pod owner's own request is applied at once
-- and returns 'claimed'. Asking again while a request is open is a no-op.
CREATE OR REPLACE FUNCTION request_pod_player_claim(p_token text)
RETURNS TABLE (status text, collection_id uuid)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $function$
#variable_conflict use_column
DECLARE
  v_uid uuid := auth.uid();
  v_player pod_players;
  v_pod collections;
  v_request uuid;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'not authenticated';
  END IF;

  SELECT pp.* INTO v_player
  FROM pod_player_invites i
  JOIN pod_players pp ON pp.id = i.pod_player_id
  WHERE i.token = p_token;

  IF v_player.id IS NULL THEN
    RAISE EXCEPTION 'This invite link is not valid any more.';
  END IF;

  IF v_player.user_id IS NOT NULL OR v_player.claimed_at IS NOT NULL THEN
    RAISE EXCEPTION 'This player has already been claimed.';
  END IF;

  IF EXISTS (
    SELECT 1
    FROM match_participants g
    JOIN match_participants me ON me.match_id = g.match_id AND me.user_id = v_uid
    WHERE g.pod_player_id = v_player.id
  ) THEN
    RAISE EXCEPTION 'You and % both played in one of these games, so they can''t be merged.', v_player.display_name;
  END IF;

  SELECT * INTO v_pod FROM collections WHERE id = v_player.collection_id;

  IF v_pod.owner_id = v_uid THEN
    PERFORM _claim_pod_player(v_player.id, v_uid);
    RETURN QUERY SELECT 'claimed'::text, v_pod.id;
    RETURN;
  END IF;

  SELECT r.id INTO v_request FROM pod_player_claim_requests r
  WHERE r.pod_player_id = v_player.id AND r.requester_id = v_uid AND r.status = 'pending';

  IF v_request IS NULL THEN
    INSERT INTO pod_player_claim_requests (pod_player_id, collection_id, requester_id)
    VALUES (v_player.id, v_pod.id, v_uid)
    RETURNING id INTO v_request;

    PERFORM create_notification(
      v_pod.owner_id,
      v_uid,
      'pod_player_claim_request',
      'collection',
      v_pod.id,
      jsonb_build_object(
        'request_id', v_request,
        'collection_id', v_pod.id,
        'collection_name', v_pod.name,
        'pod_player_id', v_player.id,
        'guest_name', v_player.display_name
      )
    );
  END IF;

  RETURN QUERY SELECT 'pending'::text, v_pod.id;
END;
$function$;

-- ------------------------------------------------------------------
-- 4. The pod owner's answer
-- ------------------------------------------------------------------

-- Approving runs the claim for the requester and declines anyone else's open
-- request for the same guest. Either way the requester is told, and the
-- owner's request notification is cleared. Returns the pod id.
CREATE OR REPLACE FUNCTION decide_pod_player_claim(p_request_id uuid, p_approve boolean)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $function$
DECLARE
  v_uid uuid := auth.uid();
  v_request pod_player_claim_requests;
  v_pod collections;
  v_guest text;
  v_other pod_player_claim_requests;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'not authenticated';
  END IF;

  SELECT * INTO v_request FROM pod_player_claim_requests WHERE id = p_request_id FOR UPDATE;
  IF v_request.id IS NULL OR NOT is_collection_owner(v_request.collection_id, v_uid) THEN
    RAISE EXCEPTION 'request not found';
  END IF;
  IF v_request.status <> 'pending' THEN
    RAISE EXCEPTION 'This request has already been answered.';
  END IF;

  SELECT * INTO v_pod FROM collections WHERE id = v_request.collection_id;
  SELECT display_name INTO v_guest FROM pod_players WHERE id = v_request.pod_player_id;

  -- Clear the owner's notifications for this guest's requests that this
  -- answer settles.
  UPDATE notifications
  SET dismissed_at = now()
  WHERE type = 'pod_player_claim_request'
    AND dismissed_at IS NULL
    AND data->>'pod_player_id' = v_request.pod_player_id::text
    AND (p_approve OR data->>'request_id' = v_request.id::text);

  IF p_approve THEN
    -- Everyone else asking for this guest is declined.
    FOR v_other IN
      SELECT * FROM pod_player_claim_requests
      WHERE pod_player_id = v_request.pod_player_id
        AND status = 'pending'
        AND id <> v_request.id
    LOOP
      UPDATE pod_player_claim_requests
      SET status = 'declined', decided_at = now(), decided_by = v_uid
      WHERE id = v_other.id;

      PERFORM create_notification(
        v_other.requester_id, v_uid, 'pod_player_claim_declined', 'collection', v_pod.id,
        jsonb_build_object('collection_id', v_pod.id, 'collection_name', v_pod.name, 'guest_name', v_guest)
      );
    END LOOP;

    UPDATE pod_player_claim_requests
    SET status = 'approved', decided_at = now(), decided_by = v_uid
    WHERE id = v_request.id;

    -- May delete the guest row (and with it these requests) when the
    -- requester already plays in the pod.
    PERFORM _claim_pod_player(v_request.pod_player_id, v_request.requester_id);

    -- Joining the pod sent "added you to a pod"; the approval says it.
    UPDATE notifications
    SET dismissed_at = now()
    WHERE recipient_id = v_request.requester_id
      AND type = 'collection_invite'
      AND entity_id = v_pod.id
      AND created_at >= now();

    PERFORM create_notification(
      v_request.requester_id, v_uid, 'pod_player_claim_approved', 'collection', v_pod.id,
      jsonb_build_object('collection_id', v_pod.id, 'collection_name', v_pod.name, 'guest_name', v_guest)
    );
  ELSE
    UPDATE pod_player_claim_requests
    SET status = 'declined', decided_at = now(), decided_by = v_uid
    WHERE id = v_request.id;

    PERFORM create_notification(
      v_request.requester_id, v_uid, 'pod_player_claim_declined', 'collection', v_pod.id,
      jsonb_build_object('collection_id', v_pod.id, 'collection_name', v_pod.name, 'guest_name', v_guest)
    );
  END IF;

  RETURN v_pod.id;
END;
$function$;

-- ------------------------------------------------------------------
-- 5. Adding a guest without logging a game
-- ------------------------------------------------------------------

-- Any member of the pod may add a guest by name, with an optional usual
-- commander. A guest with the same name is reused. Returns the pod player.
CREATE OR REPLACE FUNCTION add_pod_guest(p_collection_id uuid, p_name text, p_commander text DEFAULT NULL)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $function$
DECLARE
  v_uid uuid := auth.uid();
  v_id uuid;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'not authenticated';
  END IF;

  IF NOT (is_collection_owner(p_collection_id, v_uid) OR is_collection_member(p_collection_id, v_uid)) THEN
    RAISE EXCEPTION 'pod not found';
  END IF;

  IF nullif(btrim(coalesce(p_name, '')), '') IS NULL THEN
    RAISE EXCEPTION 'Enter the guest''s name.';
  END IF;

  v_id := _pod_player_for_guest(p_collection_id, p_name, p_commander, v_uid);
  IF v_id IS NULL THEN
    RAISE EXCEPTION 'Could not add the guest.';
  END IF;
  RETURN v_id;
END;
$function$;

-- ------------------------------------------------------------------
-- 6. The invite page: also the caller's request and whether they own the pod
-- ------------------------------------------------------------------
DROP FUNCTION IF EXISTS get_pod_player_invite(text);

CREATE OR REPLACE FUNCTION get_pod_player_invite(p_token text)
RETURNS TABLE (
  pod_player_id uuid,
  display_name text,
  collection_id uuid,
  collection_name text,
  match_count bigint,
  commander_names text[],
  is_claimed boolean,
  already_in_pod boolean,
  is_pod_owner boolean,
  request_status text
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $function$
  SELECT
    pp.id,
    pp.display_name,
    c.id,
    c.name,
    (SELECT count(DISTINCT mp.match_id) FROM match_participants mp WHERE mp.pod_player_id = pp.id),
    (SELECT coalesce(array_agg(DISTINCT n ORDER BY n), '{}')
       FROM (
         SELECT btrim(mp.guest_commander_name) AS n
         FROM match_participants mp
         WHERE mp.pod_player_id = pp.id AND nullif(btrim(mp.guest_commander_name), '') IS NOT NULL
         UNION
         SELECT btrim(pp.default_commander_name)
         WHERE nullif(btrim(pp.default_commander_name), '') IS NOT NULL
       ) names),
    (pp.user_id IS NOT NULL OR pp.claimed_at IS NOT NULL),
    EXISTS (SELECT 1 FROM pod_players me
            WHERE me.collection_id = pp.collection_id AND me.user_id = auth.uid()),
    (c.owner_id = auth.uid()),
    (SELECT r.status::text FROM pod_player_claim_requests r
      WHERE r.pod_player_id = pp.id AND r.requester_id = auth.uid()
      ORDER BY r.created_at DESC LIMIT 1)
  FROM pod_player_invites i
  JOIN pod_players pp ON pp.id = i.pod_player_id
  JOIN collections c ON c.id = pp.collection_id
  WHERE i.token = p_token;
$function$;

-- ------------------------------------------------------------------
-- 7. Grants (027 locks every function down by default)
-- ------------------------------------------------------------------
REVOKE ALL ON FUNCTION _claim_pod_player(uuid, uuid) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION request_pod_player_claim(text) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION decide_pod_player_claim(uuid, boolean) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION add_pod_guest(uuid, text, text) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION get_pod_player_invite(text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION request_pod_player_claim(text) TO authenticated;
GRANT EXECUTE ON FUNCTION decide_pod_player_claim(uuid, boolean) TO authenticated;
GRANT EXECUTE ON FUNCTION add_pod_guest(uuid, text, text) TO authenticated;
GRANT EXECUTE ON FUNCTION get_pod_player_invite(text) TO authenticated;
