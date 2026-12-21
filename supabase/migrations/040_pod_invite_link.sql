-- 040: one invite link per pod.
--
-- The pod's members copy one link and share it. Opening it signed in shows
-- the pod with two choices:
--   * join the pod (join_pod_by_invite), and
--   * ask to be one of the pod's unclaimed guests (request_pod_guest_claim).
--     As with a guest's own link (038), the pod owner approves each claim and
--     is notified; nothing moves until then. The owner's own claim goes
--     through at once.
-- Signed out, the app sends the visitor to sign in and back to the link.

-- ------------------------------------------------------------------
-- 1. The link
-- ------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS pod_invites (
  collection_id uuid PRIMARY KEY REFERENCES collections(id) ON DELETE CASCADE,
  -- 64 hex characters from two random UUIDs, like pod_player_invites.
  token         text NOT NULL UNIQUE
                DEFAULT replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', ''),
  created_by    uuid REFERENCES profiles(id) ON DELETE SET NULL,
  created_at    timestamptz NOT NULL DEFAULT now()
);

COMMENT ON TABLE pod_invites IS
  'One invite link per pod. Opening it signed in offers to join the pod or to claim one of its guests (owner approves).';

ALTER TABLE pod_invites ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Pod members can view the pod invite" ON pod_invites;
CREATE POLICY "Pod members can view the pod invite"
  ON pod_invites FOR SELECT
  USING (
    is_collection_owner(collection_id, auth.uid())
    OR is_collection_member(collection_id, auth.uid())
  );

-- The pod's link, made on first use. Members only; never the personal pod.
CREATE OR REPLACE FUNCTION get_or_create_pod_invite(p_collection_id uuid)
RETURNS text
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $function$
DECLARE
  v_uid uuid := auth.uid();
  v_token text;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'not authenticated';
  END IF;
  IF NOT (is_collection_owner(p_collection_id, v_uid) OR is_collection_member(p_collection_id, v_uid)) THEN
    RAISE EXCEPTION 'Only the pod''s members can share its invite link.';
  END IF;
  IF EXISTS (SELECT 1 FROM collections WHERE id = p_collection_id AND is_personal) THEN
    RAISE EXCEPTION 'Your personal pod can''t be shared.';
  END IF;

  SELECT token INTO v_token FROM pod_invites WHERE collection_id = p_collection_id;
  IF v_token IS NULL THEN
    INSERT INTO pod_invites (collection_id, created_by)
    VALUES (p_collection_id, v_uid)
    ON CONFLICT (collection_id) DO NOTHING;
    SELECT token INTO v_token FROM pod_invites WHERE collection_id = p_collection_id;
  END IF;
  RETURN v_token;
END;
$function$;

-- ------------------------------------------------------------------
-- 2. What the link shows
-- ------------------------------------------------------------------
-- The pod, whether the caller is in it, and its unclaimed guests with what
-- they played and the caller's latest claim request for each.
CREATE OR REPLACE FUNCTION get_pod_invite(p_token text)
RETURNS jsonb
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $function$
  SELECT jsonb_build_object(
    'collection_id', c.id,
    'collection_name', c.name,
    'owner_username', (SELECT p.username FROM profiles p WHERE p.id = c.owner_id),
    'member_count', (SELECT count(*) FROM collection_members cm WHERE cm.collection_id = c.id),
    'is_member', (c.owner_id = auth.uid() OR is_collection_member(c.id, auth.uid())),
    'is_owner', (c.owner_id = auth.uid()),
    'guests', coalesce((
      SELECT jsonb_agg(g ORDER BY g->>'display_name')
      FROM (
        SELECT jsonb_build_object(
          'pod_player_id', pp.id,
          'display_name', pp.display_name,
          'match_count', (SELECT count(DISTINCT mp.match_id) FROM match_participants mp WHERE mp.pod_player_id = pp.id),
          'commander_names', (
            SELECT coalesce(jsonb_agg(DISTINCT n), '[]'::jsonb)
            FROM (
              SELECT btrim(mp.guest_commander_name) AS n
              FROM match_participants mp
              WHERE mp.pod_player_id = pp.id AND nullif(btrim(mp.guest_commander_name), '') IS NOT NULL
              UNION
              SELECT btrim(pp.default_commander_name)
              WHERE nullif(btrim(pp.default_commander_name), '') IS NOT NULL
            ) names
          ),
          'request_status', (
            SELECT r.status::text FROM pod_player_claim_requests r
            WHERE r.pod_player_id = pp.id AND r.requester_id = auth.uid()
            ORDER BY r.created_at DESC LIMIT 1
          )
        ) AS g
        FROM pod_players pp
        WHERE pp.collection_id = c.id
          AND pp.user_id IS NULL
          AND pp.claimed_at IS NULL
      ) guests
    ), '[]'::jsonb)
  )
  FROM pod_invites i
  JOIN collections c ON c.id = i.collection_id
  WHERE i.token = p_token;
$function$;

-- ------------------------------------------------------------------
-- 3. Joining
-- ------------------------------------------------------------------
CREATE OR REPLACE FUNCTION join_pod_by_invite(p_token text)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $function$
DECLARE
  v_uid uuid := auth.uid();
  v_pod uuid;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'not authenticated';
  END IF;
  SELECT collection_id INTO v_pod FROM pod_invites WHERE token = p_token;
  IF v_pod IS NULL THEN
    RAISE EXCEPTION 'This invite link is not valid any more.';
  END IF;

  -- The member trigger (033) adds their pod player.
  INSERT INTO collection_members (collection_id, user_id, role)
  VALUES (v_pod, v_uid, 'member')
  ON CONFLICT (collection_id, user_id) DO NOTHING;

  RETURN v_pod;
END;
$function$;

-- ------------------------------------------------------------------
-- 4. Claiming a guest from the pod's link
-- ------------------------------------------------------------------
-- The request logic of request_pod_player_claim (038), for a pod player id.
CREATE OR REPLACE FUNCTION _request_pod_player_claim(p_pod_player_id uuid, p_uid uuid)
RETURNS TABLE (status text, collection_id uuid)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $function$
#variable_conflict use_column
DECLARE
  v_player pod_players;
  v_pod collections;
  v_request uuid;
BEGIN
  SELECT * INTO v_player FROM pod_players WHERE id = p_pod_player_id;

  IF v_player.id IS NULL THEN
    RAISE EXCEPTION 'This guest is no longer in the pod.';
  END IF;

  IF v_player.user_id IS NOT NULL OR v_player.claimed_at IS NOT NULL THEN
    RAISE EXCEPTION 'This player has already been claimed.';
  END IF;

  IF EXISTS (
    SELECT 1
    FROM match_participants g
    JOIN match_participants me ON me.match_id = g.match_id AND me.user_id = p_uid
    WHERE g.pod_player_id = v_player.id
  ) THEN
    RAISE EXCEPTION 'You and % both played in one of these games, so they can''t be merged.', v_player.display_name;
  END IF;

  SELECT * INTO v_pod FROM collections WHERE id = v_player.collection_id;

  IF v_pod.owner_id = p_uid THEN
    PERFORM _claim_pod_player(v_player.id, p_uid);
    RETURN QUERY SELECT 'claimed'::text, v_pod.id;
    RETURN;
  END IF;

  SELECT r.id INTO v_request FROM pod_player_claim_requests r
  WHERE r.pod_player_id = v_player.id AND r.requester_id = p_uid AND r.status = 'pending';

  IF v_request IS NULL THEN
    INSERT INTO pod_player_claim_requests (pod_player_id, collection_id, requester_id)
    VALUES (v_player.id, v_pod.id, p_uid)
    RETURNING id INTO v_request;

    PERFORM create_notification(
      v_pod.owner_id,
      p_uid,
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

-- A guest's own link (038) now uses the shared logic.
CREATE OR REPLACE FUNCTION request_pod_player_claim(p_token text)
RETURNS TABLE (status text, collection_id uuid)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $function$
DECLARE
  v_uid uuid := auth.uid();
  v_player_id uuid;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'not authenticated';
  END IF;
  SELECT i.pod_player_id INTO v_player_id FROM pod_player_invites i WHERE i.token = p_token;
  IF v_player_id IS NULL THEN
    RAISE EXCEPTION 'This invite link is not valid any more.';
  END IF;
  RETURN QUERY SELECT * FROM _request_pod_player_claim(v_player_id, v_uid);
END;
$function$;

-- Ask to be one of the pod's guests from the pod's link.
CREATE OR REPLACE FUNCTION request_pod_guest_claim(p_token text, p_pod_player_id uuid)
RETURNS TABLE (status text, collection_id uuid)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $function$
DECLARE
  v_uid uuid := auth.uid();
  v_pod uuid;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'not authenticated';
  END IF;
  SELECT i.collection_id INTO v_pod FROM pod_invites i WHERE i.token = p_token;
  IF v_pod IS NULL THEN
    RAISE EXCEPTION 'This invite link is not valid any more.';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pod_players pp WHERE pp.id = p_pod_player_id AND pp.collection_id = v_pod) THEN
    RAISE EXCEPTION 'This guest isn''t in this pod.';
  END IF;
  RETURN QUERY SELECT * FROM _request_pod_player_claim(p_pod_player_id, v_uid);
END;
$function$;

-- ------------------------------------------------------------------
-- 5. Grants
-- ------------------------------------------------------------------
REVOKE ALL ON FUNCTION get_or_create_pod_invite(uuid) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION get_pod_invite(text) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION join_pod_by_invite(text) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION _request_pod_player_claim(uuid, uuid) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION request_pod_player_claim(text) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION request_pod_guest_claim(text, uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION get_or_create_pod_invite(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION get_pod_invite(text) TO authenticated;
GRANT EXECUTE ON FUNCTION join_pod_by_invite(text) TO authenticated;
GRANT EXECUTE ON FUNCTION request_pod_player_claim(text) TO authenticated;
GRANT EXECUTE ON FUNCTION request_pod_guest_claim(text, uuid) TO authenticated;
