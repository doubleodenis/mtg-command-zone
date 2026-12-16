-- 033: Guests become pod players.
--
-- Until now a guest was only a name typed into one slot of one match, so
-- "Jake" in ten matches was ten unrelated slots, and claiming meant asking
-- for each slot separately. This migration gives every pod (a `collections`
-- row) one list of the people who play in it:
--
--   * pod_players: a pod, a display name, an optional account (user_id) and
--     a default commander. Every registered pod member has a row; a guest is
--     a row with no account.
--   * matches.pod_id: the pod a match was logged in. Every new match has one;
--     a player with no pod logs into a personal pod made for them.
--   * match_participants.pod_player_id: which pod player sat in the slot.
--     It is always worked out by the database from the match's pod and the
--     slot's user_id or guest name (same name in the same pod = one player),
--     so the app never has to send it and can't point it somewhere else.
--   * pod_player_invites + claim_pod_player(): one invite link per guest pod
--     player. Opening it signed in attaches the account to that player, and
--     every past match comes along. This replaces both per-match claim flows
--     (the name search with approval, and the per-match invite link), so
--     match_invite_tokens is dropped and open claim requests are cleared.
--
-- Existing data (choice D in the PRD): every match is given a pod (the
-- first pod it was approved into, otherwise its logger's personal pod), and
-- every slot is linked to a pod player, guest names merged per pod.
-- Ratings are rebuilt from scratch by the pod-only rating change that
-- follows this one; nothing here touches ratings.

-- ------------------------------------------------------------------
-- 1. Schema
-- ------------------------------------------------------------------
ALTER TABLE collections
  ADD COLUMN IF NOT EXISTS is_personal boolean NOT NULL DEFAULT false;

COMMENT ON COLUMN collections.is_personal IS
  'A pod made automatically for someone who logs a match without having a pod.';

ALTER TABLE matches
  ADD COLUMN IF NOT EXISTS pod_id uuid REFERENCES collections(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS idx_matches_pod ON matches(pod_id);

COMMENT ON COLUMN matches.pod_id IS
  'The pod the match was logged in. Its players are that pod''s pod players.';

CREATE TABLE IF NOT EXISTS pod_players (
  id                     uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  collection_id          uuid NOT NULL REFERENCES collections(id) ON DELETE CASCADE,
  display_name           text NOT NULL,
  user_id                uuid REFERENCES profiles(id) ON DELETE SET NULL,
  default_commander_name text,
  created_by             uuid REFERENCES profiles(id) ON DELETE SET NULL,
  created_at             timestamptz NOT NULL DEFAULT now(),
  claimed_at             timestamptz,
  CONSTRAINT pod_players_display_name_length
    CHECK (char_length(btrim(display_name)) BETWEEN 1 AND 60),
  CONSTRAINT pod_players_default_commander_length
    CHECK (default_commander_name IS NULL OR char_length(default_commander_name) <= 200),
  CONSTRAINT pod_players_collection_user_key UNIQUE (collection_id, user_id)
);

-- Same name in the same pod = one guest. Claimed players are left out so a
-- claimed player whose account is later deleted can't block a new guest.
CREATE UNIQUE INDEX IF NOT EXISTS pod_players_guest_name_key
  ON pod_players (collection_id, lower(btrim(display_name)))
  WHERE user_id IS NULL AND claimed_at IS NULL;

CREATE INDEX IF NOT EXISTS idx_pod_players_user ON pod_players(user_id);

COMMENT ON TABLE pod_players IS
  'Everyone who plays in a pod: registered members and guests without an account.';

ALTER TABLE match_participants
  ADD COLUMN IF NOT EXISTS pod_player_id uuid REFERENCES pod_players(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS idx_match_participants_pod_player
  ON match_participants(pod_player_id);

CREATE TABLE IF NOT EXISTS pod_player_invites (
  pod_player_id uuid PRIMARY KEY REFERENCES pod_players(id) ON DELETE CASCADE,
  -- 64 hex characters from two random UUIDs.
  token         text NOT NULL UNIQUE
                DEFAULT replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', ''),
  created_by    uuid REFERENCES profiles(id) ON DELETE SET NULL,
  created_at    timestamptz NOT NULL DEFAULT now()
);

COMMENT ON TABLE pod_player_invites IS
  'One invite link per guest pod player. Opening it signed in claims the player (claim_pod_player).';

-- ------------------------------------------------------------------
-- 2. Internal helpers (not callable by app users)
-- ------------------------------------------------------------------

-- The pod player for an account in a pod, created if missing.
CREATE OR REPLACE FUNCTION _pod_player_for_user(p_collection_id uuid, p_user_id uuid)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $function$
DECLARE
  v_id uuid;
BEGIN
  SELECT id INTO v_id FROM pod_players
  WHERE collection_id = p_collection_id AND user_id = p_user_id;
  IF v_id IS NOT NULL THEN
    RETURN v_id;
  END IF;

  INSERT INTO pod_players (collection_id, display_name, user_id, created_by)
  SELECT p_collection_id, left(p.username, 60), p.id, p.id
  FROM profiles p WHERE p.id = p_user_id
  ON CONFLICT (collection_id, user_id) DO NOTHING
  RETURNING id INTO v_id;

  IF v_id IS NULL THEN
    SELECT id INTO v_id FROM pod_players
    WHERE collection_id = p_collection_id AND user_id = p_user_id;
  END IF;
  RETURN v_id;
END;
$function$;

-- The unclaimed guest with this name in a pod, created if missing. A
-- commander picked for the guest becomes their default commander.
CREATE OR REPLACE FUNCTION _pod_player_for_guest(
  p_collection_id uuid,
  p_name text,
  p_commander text,
  p_created_by uuid
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $function$
DECLARE
  v_id uuid;
  v_name text := left(btrim(p_name), 60);
  v_commander text := nullif(btrim(coalesce(p_commander, '')), '');
BEGIN
  IF v_name IS NULL OR v_name = '' THEN
    RETURN NULL;
  END IF;

  SELECT id INTO v_id FROM pod_players
  WHERE collection_id = p_collection_id
    AND user_id IS NULL AND claimed_at IS NULL
    AND lower(btrim(display_name)) = lower(v_name);

  IF v_id IS NULL THEN
    INSERT INTO pod_players (collection_id, display_name, default_commander_name, created_by)
    VALUES (p_collection_id, v_name, v_commander, p_created_by)
    ON CONFLICT DO NOTHING
    RETURNING id INTO v_id;

    IF v_id IS NULL THEN
      SELECT id INTO v_id FROM pod_players
      WHERE collection_id = p_collection_id
        AND user_id IS NULL AND claimed_at IS NULL
        AND lower(btrim(display_name)) = lower(v_name);
    END IF;
  ELSIF v_commander IS NOT NULL THEN
    UPDATE pod_players SET default_commander_name = v_commander WHERE id = v_id;
  END IF;

  RETURN v_id;
END;
$function$;

-- A user's personal pod, created if missing.
CREATE OR REPLACE FUNCTION _personal_pod_for(p_user_id uuid)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $function$
DECLARE
  v_id uuid;
BEGIN
  SELECT id INTO v_id FROM collections
  WHERE owner_id = p_user_id AND is_personal
  ORDER BY created_at
  LIMIT 1;
  IF v_id IS NOT NULL THEN
    RETURN v_id;
  END IF;

  INSERT INTO collections (owner_id, name, description, is_public, match_add_permission, is_personal)
  SELECT p.id, left(p.username, 50) || '''s games',
         'Made automatically for games logged outside any other pod.',
         false, 'owner_only', true
  FROM profiles p WHERE p.id = p_user_id
  RETURNING id INTO v_id;

  IF v_id IS NOT NULL THEN
    INSERT INTO collection_members (collection_id, user_id, role)
    VALUES (v_id, p_user_id, 'owner')
    ON CONFLICT (collection_id, user_id) DO NOTHING;
  END IF;

  RETURN v_id;
END;
$function$;

-- ------------------------------------------------------------------
-- 3. Triggers
-- ------------------------------------------------------------------

-- Every pod member has a pod player.
CREATE OR REPLACE FUNCTION add_pod_player_for_member()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $function$
BEGIN
  PERFORM _pod_player_for_user(NEW.collection_id, NEW.user_id);
  RETURN NEW;
END;
$function$;

DROP TRIGGER IF EXISTS trg_add_pod_player_for_member ON collection_members;
CREATE TRIGGER trg_add_pod_player_for_member
  AFTER INSERT ON collection_members
  FOR EACH ROW EXECUTE FUNCTION add_pod_player_for_member();

-- A match can only be logged in a pod its logger belongs to.
CREATE OR REPLACE FUNCTION enforce_match_pod_membership()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $function$
BEGIN
  -- service_role / migrations / maintenance scripts
  IF auth.uid() IS NULL OR NEW.pod_id IS NULL THEN
    RETURN NEW;
  END IF;

  IF TG_OP = 'UPDATE' AND NEW.pod_id IS NOT DISTINCT FROM OLD.pod_id THEN
    RETURN NEW;
  END IF;

  IF TG_OP = 'UPDATE' AND OLD.pod_id IS NOT NULL THEN
    RAISE EXCEPTION 'not authorized: a match can''t be moved to another pod';
  END IF;

  IF NOT (is_collection_owner(NEW.pod_id, auth.uid())
          OR is_collection_member(NEW.pod_id, auth.uid())) THEN
    RAISE EXCEPTION 'not authorized: you can only log matches in a pod you belong to';
  END IF;

  RETURN NEW;
END;
$function$;

DROP TRIGGER IF EXISTS trg_enforce_match_pod_membership ON matches;
CREATE TRIGGER trg_enforce_match_pod_membership
  BEFORE INSERT OR UPDATE OF pod_id ON matches
  FOR EACH ROW EXECUTE FUNCTION enforce_match_pod_membership();

-- Link each slot to its pod player. Runs on insert and whenever the slot's
-- player changes, and ignores any pod_player_id the client sent.
CREATE OR REPLACE FUNCTION assign_participant_pod_player()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $function$
DECLARE
  v_match matches;
BEGIN
  SELECT * INTO v_match FROM matches WHERE id = NEW.match_id;

  IF v_match.pod_id IS NULL THEN
    NEW.pod_player_id := NULL;
  ELSIF NEW.user_id IS NOT NULL THEN
    NEW.pod_player_id := _pod_player_for_user(v_match.pod_id, NEW.user_id);
  ELSE
    NEW.pod_player_id := _pod_player_for_guest(
      v_match.pod_id, NEW.placeholder_name, NEW.guest_commander_name, v_match.created_by
    );
  END IF;

  RETURN NEW;
END;
$function$;

DROP TRIGGER IF EXISTS trg_assign_participant_pod_player ON match_participants;
CREATE TRIGGER trg_assign_participant_pod_player
  BEFORE INSERT OR UPDATE OF user_id, placeholder_name, pod_player_id ON match_participants
  FOR EACH ROW EXECUTE FUNCTION assign_participant_pod_player();

-- The claim function below changes user_id on slots it has already
-- checked. It marks its own transaction so the per-slot guard lets it
-- through; app users can't set this (set_config is not exposed).
CREATE OR REPLACE FUNCTION enforce_participant_self_update_columns()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $function$
BEGIN
  -- service_role / triggers / pg_cron
  IF auth.uid() IS NULL THEN
    RETURN NEW;
  END IF;

  -- claim_pod_player() has already checked the claim.
  IF current_setting('app.pod_player_claim', true) = 'on' THEN
    RETURN NEW;
  END IF;

  -- The match logger owns the result and may edit the row.
  IF EXISTS (
    SELECT 1 FROM matches
    WHERE id = NEW.match_id AND created_by = auth.uid()
  ) THEN
    RETURN NEW;
  END IF;

  -- Only the logger (or a pod player claim) attaches an account to a slot.
  IF NEW.user_id IS DISTINCT FROM OLD.user_id THEN
    RAISE EXCEPTION 'not authorized: only the match logger can assign a participant slot';
  END IF;

  -- Per-slot claim requests are gone; claiming happens per pod player.
  IF NEW.claim_status IS DISTINCT FROM OLD.claim_status
     OR NEW.claimed_by IS DISTINCT FROM OLD.claimed_by THEN
    RAISE EXCEPTION 'not authorized: guest players are claimed with their pod invite link';
  END IF;

  IF NEW.placeholder_name     IS DISTINCT FROM OLD.placeholder_name
     OR NEW.guest_commander_name IS DISTINCT FROM OLD.guest_commander_name
     OR NEW.pod_player_id     IS DISTINCT FROM OLD.pod_player_id THEN
    RAISE EXCEPTION 'not authorized: only the match logger can change a guest player';
  END IF;

  IF NEW.is_winner IS DISTINCT FROM OLD.is_winner
     OR NEW.team     IS DISTINCT FROM OLD.team
     OR NEW.match_id IS DISTINCT FROM OLD.match_id THEN
    RAISE EXCEPTION 'not authorized: only the match creator can change the match result';
  END IF;

  RETURN NEW;
END;
$function$;

-- The old per-slot claim request policy is no longer used.
DROP POLICY IF EXISTS "Users can submit claims on placeholder slots" ON match_participants;

-- ------------------------------------------------------------------
-- 4. Row level security
-- ------------------------------------------------------------------
ALTER TABLE pod_players ENABLE ROW LEVEL SECURITY;
ALTER TABLE pod_player_invites ENABLE ROW LEVEL SECURITY;

-- Pod players are as visible as their pod. Writes go through the triggers
-- and functions in this file only.
DROP POLICY IF EXISTS "Pod players follow pod visibility" ON pod_players;
CREATE POLICY "Pod players follow pod visibility"
  ON pod_players FOR SELECT
  USING (
    is_collection_public(collection_id)
    OR is_collection_owner(collection_id, auth.uid())
    OR is_collection_member(collection_id, auth.uid())
  );

-- Invite links are visible to the pod's members, who share them.
DROP POLICY IF EXISTS "Pod members can view invites" ON pod_player_invites;
CREATE POLICY "Pod members can view invites"
  ON pod_player_invites FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM pod_players pp
      WHERE pp.id = pod_player_invites.pod_player_id
        AND (is_collection_owner(pp.collection_id, auth.uid())
             OR is_collection_member(pp.collection_id, auth.uid()))
    )
  );

-- The logger of a match may add it to their pod even when they didn't play
-- in it (one person often logs for the whole table). Otherwise unchanged.
DROP POLICY IF EXISTS "Members can add matches based on permissions" ON collection_matches;
CREATE POLICY "Members can add matches based on permissions"
  ON collection_matches FOR INSERT
  WITH CHECK (
    auth.uid() = added_by
    AND EXISTS (
      SELECT 1 FROM collections c
      WHERE c.id = collection_matches.collection_id
        AND (
          c.owner_id = auth.uid()
          OR (
            c.match_add_permission IN ('any_member', 'any_member_approval_required')
            AND EXISTS (
              SELECT 1 FROM collection_members cm
              WHERE cm.collection_id = c.id AND cm.user_id = auth.uid()
            )
          )
        )
    )
    AND (
      EXISTS (
        SELECT 1 FROM match_participants mp
        WHERE mp.match_id = collection_matches.match_id AND mp.user_id = auth.uid()
      )
      OR EXISTS (
        SELECT 1 FROM matches m
        WHERE m.id = collection_matches.match_id AND m.created_by = auth.uid()
      )
    )
  );

-- ------------------------------------------------------------------
-- 5. Functions the app calls
-- ------------------------------------------------------------------

-- The caller's personal pod, created if missing.
CREATE OR REPLACE FUNCTION get_or_create_personal_pod()
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $function$
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'not authenticated';
  END IF;
  RETURN _personal_pod_for(auth.uid());
END;
$function$;

-- The invite link token for a guest pod player, made on first ask. Any
-- member of the pod may get it.
CREATE OR REPLACE FUNCTION get_or_create_pod_player_invite(p_pod_player_id uuid)
RETURNS text
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $function$
DECLARE
  v_player pod_players;
  v_token text;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'not authenticated';
  END IF;

  SELECT * INTO v_player FROM pod_players WHERE id = p_pod_player_id;
  IF v_player.id IS NULL
     OR NOT (is_collection_owner(v_player.collection_id, auth.uid())
             OR is_collection_member(v_player.collection_id, auth.uid())) THEN
    RAISE EXCEPTION 'pod player not found';
  END IF;

  IF v_player.user_id IS NOT NULL OR v_player.claimed_at IS NOT NULL THEN
    RAISE EXCEPTION 'this player already has an account';
  END IF;

  SELECT token INTO v_token FROM pod_player_invites WHERE pod_player_id = v_player.id;
  IF v_token IS NULL THEN
    INSERT INTO pod_player_invites (pod_player_id, created_by)
    VALUES (v_player.id, auth.uid())
    ON CONFLICT (pod_player_id) DO NOTHING
    RETURNING token INTO v_token;
    IF v_token IS NULL THEN
      SELECT token INTO v_token FROM pod_player_invites WHERE pod_player_id = v_player.id;
    END IF;
  END IF;

  RETURN v_token;
END;
$function$;

-- What an invite link is for, so the invite page can show it before the
-- guest claims it. Only someone holding the token can look it up.
CREATE OR REPLACE FUNCTION get_pod_player_invite(p_token text)
RETURNS TABLE (
  pod_player_id uuid,
  display_name text,
  collection_id uuid,
  collection_name text,
  match_count bigint,
  commander_names text[],
  is_claimed boolean,
  already_in_pod boolean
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
            WHERE me.collection_id = pp.collection_id AND me.user_id = auth.uid())
  FROM pod_player_invites i
  JOIN pod_players pp ON pp.id = i.pod_player_id
  JOIN collections c ON c.id = pp.collection_id
  WHERE i.token = p_token;
$function$;

-- Claim a guest pod player with its invite link. The caller's account is
-- attached to the player and to every match the player sat in; the guest's
-- commanders become decks on the account (reusing a deck with the same
-- commander), and slots that end up with a deck count as confirmed. If the
-- caller already plays in the pod under their account, the guest's matches
-- move onto that player and the guest row goes away. The caller joins the
-- pod. Returns the pod id.
CREATE OR REPLACE FUNCTION claim_pod_player(p_token text)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $function$
DECLARE
  v_uid uuid := auth.uid();
  v_player pod_players;
  v_existing uuid;
  v_target uuid;
  v_name text;
  v_deck uuid;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'not authenticated';
  END IF;

  SELECT pp.* INTO v_player
  FROM pod_player_invites i
  JOIN pod_players pp ON pp.id = i.pod_player_id
  WHERE i.token = p_token
  FOR UPDATE OF pp;

  IF v_player.id IS NULL THEN
    RAISE EXCEPTION 'This invite link is not valid any more.';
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
    RAISE EXCEPTION 'You and % both played in one of these matches, so they can''t be merged.', v_player.display_name;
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
  -- trigger links each slot to v_target.
  UPDATE match_participants
  SET user_id = v_uid,
      placeholder_name = NULL,
      claimed_by = NULL,
      claim_status = 'none',
      participant_status = CASE WHEN deck_id IS NOT NULL THEN 'confirmed'::participant_status
                                ELSE participant_status END,
      confirmed_at = CASE WHEN deck_id IS NOT NULL THEN coalesce(confirmed_at, now())
                          ELSE confirmed_at END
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
-- 6. Grants (027 locks every function down by default)
-- ------------------------------------------------------------------
REVOKE ALL ON FUNCTION _pod_player_for_user(uuid, uuid) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION _pod_player_for_guest(uuid, text, text, uuid) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION _personal_pod_for(uuid) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION add_pod_player_for_member() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION enforce_match_pod_membership() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION assign_participant_pod_player() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION enforce_participant_self_update_columns() FROM PUBLIC, anon, authenticated;

REVOKE ALL ON FUNCTION get_or_create_personal_pod() FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION get_or_create_pod_player_invite(uuid) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION get_pod_player_invite(text) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION claim_pod_player(text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION get_or_create_personal_pod() TO authenticated;
GRANT EXECUTE ON FUNCTION get_or_create_pod_player_invite(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION get_pod_player_invite(text) TO authenticated;
GRANT EXECUTE ON FUNCTION claim_pod_player(text) TO authenticated;

-- ------------------------------------------------------------------
-- 7. Existing data
-- ------------------------------------------------------------------

-- 7a. Every pod member gets a pod player.
INSERT INTO pod_players (collection_id, display_name, user_id, created_by)
SELECT cm.collection_id, left(p.username, 60), cm.user_id, cm.user_id
FROM collection_members cm
JOIN profiles p ON p.id = cm.user_id
ON CONFLICT (collection_id, user_id) DO NOTHING;

-- 7b. Every match gets a pod: the first pod it was approved into...
UPDATE matches m
SET pod_id = first_pod.collection_id
FROM (
  SELECT DISTINCT ON (match_id) match_id, collection_id
  FROM collection_matches
  WHERE approval_status = 'approved'
  ORDER BY match_id, added_at, id
) first_pod
WHERE m.id = first_pod.match_id AND m.pod_id IS NULL;

-- ...otherwise its logger's personal pod.
UPDATE matches m
SET pod_id = _personal_pod_for(m.created_by)
WHERE m.pod_id IS NULL;

INSERT INTO collection_matches (collection_id, match_id, added_by, approval_status)
SELECT m.pod_id, m.id, m.created_by, 'approved'
FROM matches m
WHERE m.pod_id IS NOT NULL
ON CONFLICT (collection_id, match_id) DO NOTHING;

-- 7c. Open per-slot claim requests and their notifications are dropped:
-- guests are now claimed with their pod invite link.
UPDATE match_participants
SET claim_status = 'none', claimed_by = NULL
WHERE user_id IS NULL AND (claim_status <> 'none' OR claimed_by IS NOT NULL);

DELETE FROM notifications WHERE type = 'claim_available';

-- 7d. Link every slot to a pod player, oldest match first so a guest's
-- default commander ends up as the last one picked for them.
DO $$
DECLARE
  r RECORD;
BEGIN
  FOR r IN
    SELECT mp.id, mp.user_id, mp.placeholder_name, mp.guest_commander_name,
           m.pod_id, m.created_by
    FROM match_participants mp
    JOIN matches m ON m.id = mp.match_id
    WHERE m.pod_id IS NOT NULL
    ORDER BY m.played_at, mp.created_at, mp.id
  LOOP
    UPDATE match_participants
    SET pod_player_id = CASE
      WHEN r.user_id IS NOT NULL THEN _pod_player_for_user(r.pod_id, r.user_id)
      ELSE _pod_player_for_guest(r.pod_id, r.placeholder_name, r.guest_commander_name, r.created_by)
    END
    WHERE id = r.id;
  END LOOP;
END;
$$;

-- 7e. The per-match invite links are replaced by pod player invites.
DROP TABLE IF EXISTS match_invite_tokens;
