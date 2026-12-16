-- ============================================
-- 034: Ratings live inside a pod; confirmation is a pod setting
-- ============================================
--
-- PR 3 of the CommandZone simplification (PRD section 6).
--
-- 1. Confirmation is a pod setting, off by default. When it is off a match
--    counts as soon as it is logged. When it is on, players other than the
--    logger confirm their own seat. Friendship, decks and the old
--    auto-approve setting no longer decide whether a game counts.
-- 2. Every pod player, guests included, has a rating per format inside the
--    pod (pod_ratings) and a combined pod rating: the games-weighted
--    average of their format ratings (pod_player_ratings view).
-- 3. Ratings are rebuilt by replaying the pod's games in order. The replay
--    runs inside the database whenever a game, a seat, a deck's bracket or
--    a pod's approval changes, and nightly as a safety net
--    (replay_all_pod_ratings, run by scripts/recalculate-ratings.ts).
-- 4. Bracket is folded into the expected score: each seat plays at its
--    rating plus 100 per bracket above 2 (or minus 100 per bracket below).
--    The separate bracket multiplier on the delta is gone.
-- 5. Global ratings, their history, the dirty-match machinery, slot claims
--    and notification types nothing sends are removed. A new
--    "match waiting for your approval" notification goes to the pod owner.
-- 6. The switched-off 2v2 and 3v3 formats are removed when no game uses
--    them.

-- ------------------------------------------------------------------
-- 1. Confirmation setting
-- ------------------------------------------------------------------
ALTER TABLE collections
  ADD COLUMN IF NOT EXISTS require_confirmation boolean NOT NULL DEFAULT false;

COMMENT ON COLUMN collections.require_confirmation IS
  'When true, players other than the logger confirm their own seat before it counts. Off by default.';

DROP FUNCTION IF EXISTS auto_confirm_collection_members(uuid, uuid);
DROP FUNCTION IF EXISTS mark_collection_matches_dirty(uuid, uuid, uuid);
ALTER TABLE collections DROP COLUMN IF EXISTS auto_approve_members;

-- Decks no longer decide whether a seat can be confirmed.
DROP TRIGGER IF EXISTS trg_confirmation_requires_deck ON match_participants;
DROP FUNCTION IF EXISTS enforce_confirmation_requires_deck();

-- A registered seat counts at once when its pod doesn't ask for
-- confirmation, and the logger's own seat always counts.
CREATE OR REPLACE FUNCTION auto_confirm_participant()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $function$
DECLARE
  v_creator uuid;
  v_require boolean;
BEGIN
  IF NEW.user_id IS NULL OR NEW.confirmed_at IS NOT NULL THEN
    RETURN NEW;
  END IF;
  IF TG_OP = 'UPDATE' AND OLD.user_id IS NOT DISTINCT FROM NEW.user_id THEN
    RETURN NEW;
  END IF;

  SELECT m.created_by, coalesce(c.require_confirmation, false)
  INTO v_creator, v_require
  FROM matches m
  LEFT JOIN collections c ON c.id = m.pod_id
  WHERE m.id = NEW.match_id;

  IF NEW.user_id = v_creator OR NOT coalesce(v_require, false) THEN
    NEW.confirmed_at := now();
    NEW.participant_status := 'confirmed';
  END IF;

  RETURN NEW;
END;
$function$;

DROP TRIGGER IF EXISTS trg_auto_confirm_participant ON match_participants;
CREATE TRIGGER trg_auto_confirm_participant
  BEFORE INSERT OR UPDATE OF user_id ON match_participants
  FOR EACH ROW EXECUTE FUNCTION auto_confirm_participant();

-- A seat that gets confirmed, however it happens, no longer needs its
-- "confirm this match" request.
CREATE OR REPLACE FUNCTION clear_confirmation_request()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $function$
BEGIN
  IF NEW.confirmed_at IS NOT NULL AND OLD.confirmed_at IS NULL AND NEW.user_id IS NOT NULL THEN
    DELETE FROM notifications
    WHERE type = 'match_pending_confirmation'
      AND entity_type = 'match'
      AND entity_id = NEW.match_id
      AND recipient_id = NEW.user_id;
  END IF;
  RETURN NULL;
END;
$function$;

DROP TRIGGER IF EXISTS trg_clear_confirmation_request ON match_participants;
CREATE TRIGGER trg_clear_confirmation_request
  AFTER UPDATE OF confirmed_at ON match_participants
  FOR EACH ROW EXECUTE FUNCTION clear_confirmation_request();

-- Switching confirmation off confirms the pod's waiting seats.
CREATE OR REPLACE FUNCTION confirm_pod_seats_when_not_required()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $function$
BEGIN
  IF OLD.require_confirmation AND NOT NEW.require_confirmation THEN
    UPDATE match_participants mp
    SET confirmed_at = now(), participant_status = 'confirmed'
    FROM matches m
    WHERE m.id = mp.match_id
      AND m.pod_id = NEW.id
      AND mp.user_id IS NOT NULL
      AND mp.confirmed_at IS NULL;
  END IF;
  RETURN NEW;
END;
$function$;

DROP TRIGGER IF EXISTS trg_confirm_pod_seats ON collections;
CREATE TRIGGER trg_confirm_pod_seats
  AFTER UPDATE OF require_confirmation ON collections
  FOR EACH ROW EXECUTE FUNCTION confirm_pod_seats_when_not_required();

-- ------------------------------------------------------------------
-- 2. Slot claims are gone (pod players are claimed by invite link, 033)
-- ------------------------------------------------------------------
DROP TRIGGER IF EXISTS on_claim_request ON match_participants;
DROP TRIGGER IF EXISTS on_claim_accepted ON match_participants;
DROP TRIGGER IF EXISTS prevent_duplicate_claim_participation ON match_participants;
DROP FUNCTION IF EXISTS notify_claim_request();
DROP FUNCTION IF EXISTS notify_claim_accepted();
DROP FUNCTION IF EXISTS check_user_not_already_participant();

CREATE OR REPLACE FUNCTION enforce_participant_self_update_columns()
RETURNS trigger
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

-- Same as 033, minus the claim columns, and a claimed slot always counts:
-- saying "this is me" confirms the player's games.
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

ALTER TABLE match_participants DROP COLUMN IF EXISTS claimed_by;
ALTER TABLE match_participants DROP COLUMN IF EXISTS claim_status;
DROP TYPE IF EXISTS claim_status;

-- ------------------------------------------------------------------
-- 3. Global ratings and the dirty-match machinery go away
-- ------------------------------------------------------------------
DROP FUNCTION IF EXISTS apply_rating_change(uuid, uuid, uuid, uuid, integer, integer, smallint, numeric, numeric, integer, integer, boolean);
DO $$
DECLARE
  f regprocedure;
BEGIN
  FOR f IN
    SELECT p.oid::regprocedure
    FROM pg_proc p
    JOIN pg_namespace n ON n.oid = p.pronamespace
    WHERE n.nspname = 'public'
      AND p.proname IN (
        'apply_rating_change', 'apply_rating_replay', 'calculate_bracket_modifier',
        'calculate_expected_score', 'calculate_rating_delta', 'clear_match_dirty_flag',
        'complete_recalculation_log', 'delete_match_rating_history', 'get_dirty_matches',
        'get_dirty_matches_batch', 'get_k_factor', 'get_leaderboard',
        'get_match_participants_for_recalc', 'get_or_create_rating', 'get_rating_before_match',
        'mark_match_dirty', 'mark_ratings_applied', 'reset_ratings_for_recalculation',
        'start_recalculation_log', 'update_rating_history', 'update_user_rating',
        'upsert_rating_history'
      )
  LOOP
    EXECUTE format('DROP FUNCTION %s', f);
  END LOOP;
END $$;

DROP TABLE IF EXISTS rating_history;
DROP TABLE IF EXISTS ratings;

ALTER TABLE matches DROP COLUMN IF EXISTS is_dirty;
ALTER TABLE matches DROP COLUMN IF EXISTS last_recalculated_at;
ALTER TABLE matches DROP COLUMN IF EXISTS ratings_applied_at;

-- ------------------------------------------------------------------
-- 4. Pod ratings
-- ------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS pod_ratings (
  pod_player_id uuid NOT NULL REFERENCES pod_players(id) ON DELETE CASCADE,
  collection_id uuid NOT NULL REFERENCES collections(id) ON DELETE CASCADE,
  format_id uuid NOT NULL REFERENCES formats(id),
  rating integer NOT NULL DEFAULT 1000,
  matches_played integer NOT NULL DEFAULT 0,
  wins integer NOT NULL DEFAULT 0,
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (pod_player_id, format_id)
);
CREATE INDEX IF NOT EXISTS idx_pod_ratings_pod_format ON pod_ratings (collection_id, format_id, rating DESC);

CREATE TABLE IF NOT EXISTS pod_rating_history (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  pod_player_id uuid NOT NULL REFERENCES pod_players(id) ON DELETE CASCADE,
  collection_id uuid NOT NULL REFERENCES collections(id) ON DELETE CASCADE,
  match_id uuid NOT NULL REFERENCES matches(id) ON DELETE CASCADE,
  format_id uuid NOT NULL REFERENCES formats(id),
  rating_before integer NOT NULL,
  rating_after integer NOT NULL,
  delta integer NOT NULL,
  is_win boolean NOT NULL,
  player_bracket smallint NOT NULL,
  opponent_avg_rating numeric(10, 2) NOT NULL,
  opponent_avg_bracket numeric(3, 2) NOT NULL,
  k_factor integer NOT NULL,
  played_at timestamptz NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (pod_player_id, match_id)
);
CREATE INDEX IF NOT EXISTS idx_pod_rating_history_match ON pod_rating_history (match_id);
CREATE INDEX IF NOT EXISTS idx_pod_rating_history_pod ON pod_rating_history (collection_id, played_at);

ALTER TABLE pod_ratings ENABLE ROW LEVEL SECURITY;
ALTER TABLE pod_rating_history ENABLE ROW LEVEL SECURITY;

-- As visible as the pod. Only the replay writes them.
DROP POLICY IF EXISTS "Pod ratings follow pod visibility" ON pod_ratings;
CREATE POLICY "Pod ratings follow pod visibility"
  ON pod_ratings FOR SELECT
  USING (
    is_collection_public(collection_id)
    OR is_collection_owner(collection_id, auth.uid())
    OR is_collection_member(collection_id, auth.uid())
  );

DROP POLICY IF EXISTS "Pod rating history follows pod visibility" ON pod_rating_history;
CREATE POLICY "Pod rating history follows pod visibility"
  ON pod_rating_history FOR SELECT
  USING (
    is_collection_public(collection_id)
    OR is_collection_owner(collection_id, auth.uid())
    OR is_collection_member(collection_id, auth.uid())
  );

REVOKE INSERT, UPDATE, DELETE, TRUNCATE ON pod_ratings, pod_rating_history FROM anon, authenticated;

-- Combined pod rating: the games-weighted average of a player's format
-- ratings. (A plain average would be round(avg(r.rating)).)
CREATE OR REPLACE VIEW pod_player_ratings
WITH (security_invoker = true) AS
SELECT
  pp.id AS pod_player_id,
  pp.collection_id,
  pp.display_name,
  pp.user_id,
  round(sum(r.rating::numeric * r.matches_played) / sum(r.matches_played))::integer AS rating,
  sum(r.matches_played)::integer AS matches_played,
  sum(r.wins)::integer AS wins
FROM pod_players pp
JOIN pod_ratings r ON r.pod_player_id = pp.id AND r.matches_played > 0
GROUP BY pp.id, pp.collection_id, pp.display_name, pp.user_id;

REVOKE INSERT, UPDATE, DELETE, TRUNCATE ON pod_player_ratings FROM anon, authenticated;

-- ------------------------------------------------------------------
-- 5. The replay
-- ------------------------------------------------------------------
-- Rebuild one pod's ratings from its approved games, oldest first. Every
-- seat at the table is an opponent; a seat is rated when it is a guest or a
-- confirmed player. All rated seats in a game move from the same
-- before-ratings. Returns the number of games rated.
CREATE OR REPLACE FUNCTION _replay_pod_ratings(p_pod uuid)
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $function$
DECLARE
  v_match record;
  v_rated integer;
  v_games integer := 0;
BEGIN
  IF p_pod IS NULL THEN
    RETURN 0;
  END IF;

  -- One replay per pod at a time.
  PERFORM pg_advisory_xact_lock(hashtextextended('pod_ratings:' || p_pod::text, 0));

  DELETE FROM pod_rating_history WHERE collection_id = p_pod;
  DELETE FROM pod_ratings WHERE collection_id = p_pod;

  FOR v_match IN
    SELECT m.id, m.format_id, m.played_at
    FROM matches m
    WHERE m.pod_id = p_pod
      AND EXISTS (
        SELECT 1 FROM collection_matches cm
        WHERE cm.match_id = m.id
          AND cm.collection_id = p_pod
          AND cm.approval_status = 'approved'
      )
    ORDER BY m.played_at, m.id
  LOOP
    WITH seats AS (
      SELECT DISTINCT ON (mp.pod_player_id)
        mp.pod_player_id,
        mp.is_winner,
        (mp.user_id IS NULL OR mp.confirmed_at IS NOT NULL) AS rated,
        coalesce(d.bracket, 2)::integer AS bracket,
        coalesce(r.rating, 1000) AS rating,
        coalesce(r.matches_played, 0) AS matches_played
      FROM match_participants mp
      LEFT JOIN decks d ON d.id = mp.deck_id
      LEFT JOIN pod_ratings r
        ON r.pod_player_id = mp.pod_player_id AND r.format_id = v_match.format_id
      WHERE mp.match_id = v_match.id
        AND mp.pod_player_id IS NOT NULL
      ORDER BY mp.pod_player_id, mp.is_winner DESC, mp.id
    ),
    totals AS (
      SELECT
        count(*) AS n,
        sum(power(10::float8, (s.rating + 100 * (s.bracket - 2))::float8 / 400)) AS factor_sum,
        sum(s.rating) AS rating_sum,
        sum(s.bracket) AS bracket_sum
      FROM seats s
    ),
    calc AS (
      SELECT
        s.*,
        CASE WHEN s.matches_played <= 20 THEN 32
             WHEN s.matches_played <= 50 THEN 24
             ELSE 16 END AS k,
        power(10::float8, (s.rating + 100 * (s.bracket - 2))::float8 / 400) / t.factor_sum AS expected,
        (t.rating_sum - s.rating)::numeric / (t.n - 1) AS opp_rating,
        (t.bracket_sum - s.bracket)::numeric / (t.n - 1) AS opp_bracket
      FROM seats s
      CROSS JOIN totals t
      WHERE s.rated AND t.n >= 2
    ),
    moved AS (
      SELECT c.*,
        floor(c.k * ((CASE WHEN c.is_winner THEN 1 ELSE 0 END) - c.expected) + 0.5)::integer AS delta
      FROM calc c
    ),
    hist AS (
      INSERT INTO pod_rating_history (
        pod_player_id, collection_id, match_id, format_id,
        rating_before, rating_after, delta, is_win, player_bracket,
        opponent_avg_rating, opponent_avg_bracket, k_factor, played_at
      )
      SELECT
        mv.pod_player_id, p_pod, v_match.id, v_match.format_id,
        mv.rating, mv.rating + mv.delta, mv.delta, mv.is_winner, mv.bracket,
        round(mv.opp_rating, 2), round(mv.opp_bracket, 2), mv.k, v_match.played_at
      FROM moved mv
      RETURNING 1
    )
    INSERT INTO pod_ratings (pod_player_id, collection_id, format_id, rating, matches_played, wins, updated_at)
    SELECT mv.pod_player_id, p_pod, v_match.format_id, mv.rating + mv.delta,
           mv.matches_played + 1, CASE WHEN mv.is_winner THEN 1 ELSE 0 END, now()
    FROM moved mv
    ON CONFLICT (pod_player_id, format_id) DO UPDATE
    SET rating = EXCLUDED.rating,
        matches_played = EXCLUDED.matches_played,
        wins = pod_ratings.wins + EXCLUDED.wins,
        updated_at = now();

    GET DIAGNOSTICS v_rated = ROW_COUNT;
    IF v_rated > 0 THEN
      v_games := v_games + 1;
    END IF;
  END LOOP;

  RETURN v_games;
END;
$function$;

CREATE OR REPLACE FUNCTION _replay_pods(p_pods uuid[])
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $function$
DECLARE
  v_pod uuid;
BEGIN
  FOR v_pod IN
    SELECT DISTINCT x FROM unnest(p_pods) AS x WHERE x IS NOT NULL ORDER BY x
  LOOP
    PERFORM _replay_pod_ratings(v_pod);
  END LOOP;
END;
$function$;

-- Trigger functions: work out which pods a statement touched.
CREATE OR REPLACE FUNCTION replay_pods_for_participants()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $function$
DECLARE
  v_pods uuid[];
BEGIN
  IF TG_OP = 'INSERT' THEN
    SELECT array_agg(DISTINCT m.pod_id) INTO v_pods
    FROM new_rows n JOIN matches m ON m.id = n.match_id;
  ELSIF TG_OP = 'DELETE' THEN
    SELECT array_agg(DISTINCT m.pod_id) INTO v_pods
    FROM old_rows o JOIN matches m ON m.id = o.match_id;
  ELSE
    SELECT array_agg(DISTINCT m.pod_id) INTO v_pods
    FROM (
      SELECT match_id FROM old_rows
      UNION
      SELECT match_id FROM new_rows
    ) x
    JOIN matches m ON m.id = x.match_id;
  END IF;
  PERFORM _replay_pods(v_pods);
  RETURN NULL;
END;
$function$;

CREATE OR REPLACE FUNCTION replay_pods_for_matches()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $function$
DECLARE
  v_pods uuid[];
BEGIN
  IF TG_OP = 'DELETE' THEN
    SELECT array_agg(DISTINCT pod_id) INTO v_pods FROM old_rows;
  ELSE
    SELECT array_agg(DISTINCT p) INTO v_pods
    FROM (
      SELECT o.pod_id AS p
      FROM old_rows o JOIN new_rows n ON n.id = o.id
      WHERE o.played_at IS DISTINCT FROM n.played_at
         OR o.format_id IS DISTINCT FROM n.format_id
         OR o.pod_id IS DISTINCT FROM n.pod_id
      UNION
      SELECT n.pod_id
      FROM old_rows o JOIN new_rows n ON n.id = o.id
      WHERE o.played_at IS DISTINCT FROM n.played_at
         OR o.format_id IS DISTINCT FROM n.format_id
         OR o.pod_id IS DISTINCT FROM n.pod_id
    ) x;
  END IF;
  PERFORM _replay_pods(v_pods);
  RETURN NULL;
END;
$function$;

CREATE OR REPLACE FUNCTION replay_pods_for_collection_matches()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $function$
DECLARE
  v_pods uuid[];
BEGIN
  IF TG_OP = 'INSERT' THEN
    SELECT array_agg(DISTINCT collection_id) INTO v_pods FROM new_rows;
  ELSIF TG_OP = 'DELETE' THEN
    SELECT array_agg(DISTINCT collection_id) INTO v_pods FROM old_rows;
  ELSE
    SELECT array_agg(DISTINCT c) INTO v_pods
    FROM (SELECT collection_id AS c FROM old_rows UNION SELECT collection_id FROM new_rows) x;
  END IF;
  PERFORM _replay_pods(v_pods);
  RETURN NULL;
END;
$function$;

CREATE OR REPLACE FUNCTION replay_pods_for_decks()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $function$
DECLARE
  v_pods uuid[];
BEGIN
  SELECT array_agg(DISTINCT m.pod_id) INTO v_pods
  FROM old_rows o
  JOIN new_rows n ON n.id = o.id AND n.bracket IS DISTINCT FROM o.bracket
  JOIN match_participants mp ON mp.deck_id = n.id
  JOIN matches m ON m.id = mp.match_id;
  PERFORM _replay_pods(v_pods);
  RETURN NULL;
END;
$function$;

DROP TRIGGER IF EXISTS trg_replay_participants_insert ON match_participants;
DROP TRIGGER IF EXISTS trg_replay_participants_update ON match_participants;
DROP TRIGGER IF EXISTS trg_replay_participants_delete ON match_participants;
CREATE TRIGGER trg_replay_participants_insert
  AFTER INSERT ON match_participants
  REFERENCING NEW TABLE AS new_rows
  FOR EACH STATEMENT EXECUTE FUNCTION replay_pods_for_participants();
CREATE TRIGGER trg_replay_participants_update
  AFTER UPDATE ON match_participants
  REFERENCING OLD TABLE AS old_rows NEW TABLE AS new_rows
  FOR EACH STATEMENT EXECUTE FUNCTION replay_pods_for_participants();
CREATE TRIGGER trg_replay_participants_delete
  AFTER DELETE ON match_participants
  REFERENCING OLD TABLE AS old_rows
  FOR EACH STATEMENT EXECUTE FUNCTION replay_pods_for_participants();

DROP TRIGGER IF EXISTS trg_replay_matches_update ON matches;
DROP TRIGGER IF EXISTS trg_replay_matches_delete ON matches;
CREATE TRIGGER trg_replay_matches_update
  AFTER UPDATE ON matches
  REFERENCING OLD TABLE AS old_rows NEW TABLE AS new_rows
  FOR EACH STATEMENT EXECUTE FUNCTION replay_pods_for_matches();
CREATE TRIGGER trg_replay_matches_delete
  AFTER DELETE ON matches
  REFERENCING OLD TABLE AS old_rows
  FOR EACH STATEMENT EXECUTE FUNCTION replay_pods_for_matches();

DROP TRIGGER IF EXISTS trg_replay_collection_matches_insert ON collection_matches;
DROP TRIGGER IF EXISTS trg_replay_collection_matches_update ON collection_matches;
DROP TRIGGER IF EXISTS trg_replay_collection_matches_delete ON collection_matches;
CREATE TRIGGER trg_replay_collection_matches_insert
  AFTER INSERT ON collection_matches
  REFERENCING NEW TABLE AS new_rows
  FOR EACH STATEMENT EXECUTE FUNCTION replay_pods_for_collection_matches();
CREATE TRIGGER trg_replay_collection_matches_update
  AFTER UPDATE ON collection_matches
  REFERENCING OLD TABLE AS old_rows NEW TABLE AS new_rows
  FOR EACH STATEMENT EXECUTE FUNCTION replay_pods_for_collection_matches();
CREATE TRIGGER trg_replay_collection_matches_delete
  AFTER DELETE ON collection_matches
  REFERENCING OLD TABLE AS old_rows
  FOR EACH STATEMENT EXECUTE FUNCTION replay_pods_for_collection_matches();

DROP TRIGGER IF EXISTS trg_replay_decks_update ON decks;
CREATE TRIGGER trg_replay_decks_update
  AFTER UPDATE ON decks
  REFERENCING OLD TABLE AS old_rows NEW TABLE AS new_rows
  FOR EACH STATEMENT EXECUTE FUNCTION replay_pods_for_decks();

-- The nightly safety net: replay every pod and report what moved.
-- With p_dry_run nothing is written. Service role only.
CREATE OR REPLACE FUNCTION replay_all_pod_ratings(
  p_dry_run boolean DEFAULT true,
  p_triggered_by text DEFAULT 'manual'
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $function$
DECLARE
  v_before jsonb;
  v_changes jsonb;
  v_pods integer;
  v_games integer := 0;
  v_pod uuid;
  v_result jsonb;
  v_log_id uuid;
BEGIN
  IF auth.uid() IS NOT NULL THEN
    RAISE EXCEPTION 'not authorized: rating replay is a maintenance operation';
  END IF;

  SELECT coalesce(jsonb_agg(jsonb_build_object(
           'pod_player_id', pod_player_id, 'format_id', format_id,
           'rating', rating, 'matches_played', matches_played)), '[]'::jsonb)
  INTO v_before
  FROM pod_ratings;

  BEGIN
    SELECT count(*) INTO v_pods FROM collections;
    FOR v_pod IN SELECT id FROM collections ORDER BY id LOOP
      v_games := v_games + _replay_pod_ratings(v_pod);
    END LOOP;

    SELECT coalesce(jsonb_agg(jsonb_build_object(
             'pod_player_id', coalesce(a.pod_player_id, b.pod_player_id),
             'format_id', coalesce(a.format_id, b.format_id),
             'before', b.rating, 'after', a.rating,
             'games_before', b.matches_played, 'games_after', a.matches_played)
             ORDER BY abs(coalesce(a.rating, 1000) - coalesce(b.rating, 1000)) DESC), '[]'::jsonb)
    INTO v_changes
    FROM (SELECT pod_player_id, format_id, rating, matches_played FROM pod_ratings) a
    FULL JOIN jsonb_to_recordset(v_before)
      AS b(pod_player_id uuid, format_id uuid, rating integer, matches_played integer)
      ON a.pod_player_id = b.pod_player_id AND a.format_id = b.format_id
    WHERE a.rating IS DISTINCT FROM b.rating
       OR a.matches_played IS DISTINCT FROM b.matches_played;

    v_result := jsonb_build_object(
      'dry_run', p_dry_run,
      'pods', v_pods,
      'games_rated', v_games,
      'changed', jsonb_array_length(v_changes),
      'changes', v_changes
    );

    IF p_dry_run THEN
      RAISE EXCEPTION USING ERRCODE = 'RRDRY', MESSAGE = 'dry run';
    END IF;
  EXCEPTION
    WHEN SQLSTATE 'RRDRY' THEN
      RETURN v_result;
  END;

  INSERT INTO recalculation_log (batch_size, triggered_by, completed_at, matches_processed)
  VALUES (jsonb_array_length(v_changes), p_triggered_by, clock_timestamp(), v_games)
  RETURNING id INTO v_log_id;

  RETURN v_result;
END;
$function$;

-- ------------------------------------------------------------------
-- 6. Notifications: only the types something sends, plus approvals
-- ------------------------------------------------------------------
DROP POLICY IF EXISTS "Users can create collection join request notifications" ON notifications;
DROP INDEX IF EXISTS idx_notifications_join_requests;
DROP FUNCTION IF EXISTS create_notification(uuid, uuid, notification_type, notification_entity_type, uuid, jsonb);
DROP FUNCTION IF EXISTS get_notification_ttl(notification_type);

ALTER TYPE notification_type RENAME TO notification_type_old;
CREATE TYPE notification_type AS ENUM (
  'match_pending_confirmation',
  'match_pending_approval',
  'collection_invite',
  'collection_join_request',
  'friend_request',
  'friend_accepted'
);

DELETE FROM notifications
WHERE type::text NOT IN (
  'match_pending_confirmation', 'collection_invite', 'collection_join_request',
  'friend_request', 'friend_accepted'
);

ALTER TABLE notifications
  ALTER COLUMN type TYPE notification_type USING type::text::notification_type;
DROP TYPE notification_type_old;

CREATE INDEX idx_notifications_join_requests ON notifications (entity_id, triggered_by)
  WHERE type = 'collection_join_request' AND dismissed_at IS NULL;

CREATE POLICY "Users can create collection join request notifications"
  ON notifications FOR INSERT
  WITH CHECK (
    auth.uid() = actor_id
    AND auth.uid() = triggered_by
    AND type = 'collection_join_request'::notification_type
  );

CREATE OR REPLACE FUNCTION get_notification_ttl(p_type notification_type)
RETURNS interval
LANGUAGE plpgsql
IMMUTABLE
SET search_path = public, pg_temp
AS $function$
BEGIN
  RETURN CASE p_type
    WHEN 'match_pending_confirmation' THEN INTERVAL '7 days'
    WHEN 'match_pending_approval' THEN INTERVAL '30 days'
    WHEN 'collection_invite' THEN INTERVAL '14 days'
    WHEN 'collection_join_request' THEN INTERVAL '30 days'
    WHEN 'friend_request' THEN INTERVAL '30 days'
    WHEN 'friend_accepted' THEN INTERVAL '90 days'
    ELSE INTERVAL '30 days'
  END;
END;
$function$;

CREATE OR REPLACE FUNCTION create_notification(
  p_recipient_id uuid,
  p_actor_id uuid,
  p_type notification_type,
  p_entity_type notification_entity_type,
  p_entity_id uuid,
  p_data jsonb DEFAULT '{}'::jsonb
)
RETURNS notifications
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $function$
DECLARE
  v_notification notifications;
  v_ttl interval;
BEGIN
  v_ttl := get_notification_ttl(p_type);

  INSERT INTO notifications (recipient_id, actor_id, type, entity_type, entity_id, data, expires_at)
  VALUES (
    p_recipient_id, p_actor_id, p_type, p_entity_type, p_entity_id, p_data,
    CASE WHEN v_ttl IS NOT NULL THEN now() + v_ttl ELSE NULL END
  )
  RETURNING * INTO v_notification;

  RETURN v_notification;
END;
$function$;

-- A match logged into a pod that needs owner approval tells the owner.
CREATE OR REPLACE FUNCTION notify_match_pending_approval()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $function$
DECLARE
  v_pod collections;
  v_match matches;
  v_format formats;
  v_adder profiles;
BEGIN
  IF NEW.approval_status <> 'pending' THEN
    RETURN NEW;
  END IF;

  SELECT * INTO v_pod FROM collections WHERE id = NEW.collection_id;
  IF v_pod.owner_id IS NULL OR v_pod.owner_id = NEW.added_by THEN
    RETURN NEW;
  END IF;

  SELECT * INTO v_match FROM matches WHERE id = NEW.match_id;
  SELECT * INTO v_format FROM formats WHERE id = v_match.format_id;
  SELECT * INTO v_adder FROM profiles WHERE id = NEW.added_by;

  PERFORM create_notification(
    v_pod.owner_id,
    NEW.added_by,
    'match_pending_approval',
    'match',
    NEW.match_id,
    jsonb_build_object(
      'match_id', NEW.match_id,
      'collection_id', NEW.collection_id,
      'collection_name', v_pod.name,
      'format_name', v_format.name,
      'played_at', v_match.played_at,
      'adder_username', v_adder.username,
      'adder_avatar_url', v_adder.avatar_url
    )
  );
  RETURN NEW;
END;
$function$;

DROP TRIGGER IF EXISTS on_collection_match_pending ON collection_matches;
CREATE TRIGGER on_collection_match_pending
  AFTER INSERT ON collection_matches
  FOR EACH ROW EXECUTE FUNCTION notify_match_pending_approval();

-- Once the owner decides, the request goes away.
CREATE OR REPLACE FUNCTION clear_match_pending_approval()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $function$
DECLARE
  v_row record;
BEGIN
  IF TG_OP = 'DELETE' THEN
    v_row := OLD;
  ELSE
    IF NEW.approval_status = 'pending' THEN
      RETURN NEW;
    END IF;
    v_row := NEW;
  END IF;

  DELETE FROM notifications
  WHERE type = 'match_pending_approval'
    AND entity_type = 'match'
    AND entity_id = v_row.match_id
    AND data->>'collection_id' = v_row.collection_id::text;

  RETURN NULL;
END;
$function$;

DROP TRIGGER IF EXISTS on_collection_match_decided ON collection_matches;
CREATE TRIGGER on_collection_match_decided
  AFTER UPDATE OF approval_status OR DELETE ON collection_matches
  FOR EACH ROW EXECUTE FUNCTION clear_match_pending_approval();

-- Pending owner approvals that exist today get their notification.
INSERT INTO notifications (recipient_id, actor_id, type, entity_type, entity_id, data, expires_at)
SELECT c.owner_id, cm.added_by, 'match_pending_approval', 'match', cm.match_id,
       jsonb_build_object(
         'match_id', cm.match_id,
         'collection_id', cm.collection_id,
         'collection_name', c.name,
         'format_name', f.name,
         'played_at', m.played_at,
         'adder_username', p.username,
         'adder_avatar_url', p.avatar_url
       ),
       now() + INTERVAL '30 days'
FROM collection_matches cm
JOIN collections c ON c.id = cm.collection_id
JOIN matches m ON m.id = cm.match_id
JOIN formats f ON f.id = m.format_id
LEFT JOIN profiles p ON p.id = cm.added_by
WHERE cm.approval_status = 'pending'
  AND c.owner_id IS DISTINCT FROM cm.added_by;

-- ------------------------------------------------------------------
-- 7. Switched-off formats nobody played
-- ------------------------------------------------------------------
DELETE FROM formats f
WHERE f.slug IN ('2v2', '3v3')
  AND NOT f.is_active
  AND NOT EXISTS (SELECT 1 FROM matches m WHERE m.format_id = f.id);

-- ------------------------------------------------------------------
-- 8. Grants (027 locks every function down by default)
-- ------------------------------------------------------------------
REVOKE ALL ON FUNCTION auto_confirm_participant() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION confirm_pod_seats_when_not_required() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION clear_confirmation_request() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION enforce_participant_self_update_columns() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION _replay_pod_ratings(uuid) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION _replay_pods(uuid[]) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION replay_pods_for_participants() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION replay_pods_for_matches() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION replay_pods_for_collection_matches() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION replay_pods_for_decks() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION replay_all_pod_ratings(boolean, text) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION notify_match_pending_approval() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION clear_match_pending_approval() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION get_notification_ttl(notification_type) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION create_notification(uuid, uuid, notification_type, notification_entity_type, uuid, jsonb) FROM PUBLIC, anon, authenticated;

GRANT EXECUTE ON FUNCTION replay_all_pod_ratings(boolean, text) TO service_role;
GRANT EXECUTE ON FUNCTION get_notification_ttl(notification_type) TO service_role;
GRANT EXECUTE ON FUNCTION create_notification(uuid, uuid, notification_type, notification_entity_type, uuid, jsonb) TO service_role;

REVOKE ALL ON FUNCTION claim_pod_player(text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION claim_pod_player(text) TO authenticated;

-- ------------------------------------------------------------------
-- 9. Existing data: confirm waiting seats where confirmation is off (their
--    requests go with them), then rebuild every pod's ratings.
-- ------------------------------------------------------------------
UPDATE match_participants mp
SET confirmed_at = now(), participant_status = 'confirmed'
FROM matches m
JOIN collections c ON c.id = m.pod_id
WHERE m.id = mp.match_id
  AND NOT c.require_confirmation
  AND mp.user_id IS NOT NULL
  AND mp.confirmed_at IS NULL;

SELECT _replay_pods(array_agg(id)) FROM collections;
