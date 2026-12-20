-- 039: lock each seat's bracket when the game is logged.
--
-- Ratings used to read each seat's deck's current bracket (unknown decks and
-- guests counted as 2). Picking a deck later, or editing a deck's bracket,
-- replayed the pod and moved every later rating. Now every seat stores the
-- bracket it was logged with, and the replay reads that:
--   * a seat with a deck takes the deck's bracket at log time;
--   * a seat without one (an unknown deck, a guest) takes the bracket the
--     logger picks, else 2;
--   * picking a deck later, or editing a deck's bracket, changes no rating.
-- Existing seats keep the bracket the ratings use today, so no rating moves.

-- ------------------------------------------------------------------
-- 1. The column, filled with today's value
-- ------------------------------------------------------------------
ALTER TABLE match_participants ADD COLUMN IF NOT EXISTS bracket smallint;

COMMENT ON COLUMN match_participants.bracket IS
  'The bracket this seat was logged with (1-4). Ratings use it; it does not follow later deck changes.';

-- Same values the ratings already use, so skip the replay this would start.
ALTER TABLE match_participants DISABLE TRIGGER USER;
UPDATE match_participants mp
SET bracket = coalesce((SELECT d.bracket FROM decks d WHERE d.id = mp.deck_id), 2)
WHERE mp.bracket IS NULL;
ALTER TABLE match_participants ENABLE TRIGGER USER;

-- A seat logged without a bracket takes its deck's, else 2.
CREATE OR REPLACE FUNCTION set_participant_bracket()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $function$
BEGIN
  IF NEW.bracket IS NULL THEN
    SELECT d.bracket INTO NEW.bracket FROM decks d WHERE d.id = NEW.deck_id;
    NEW.bracket := coalesce(NEW.bracket, 2);
  END IF;
  RETURN NEW;
END;
$function$;

DROP TRIGGER IF EXISTS trg_set_participant_bracket ON match_participants;
CREATE TRIGGER trg_set_participant_bracket
  BEFORE INSERT ON match_participants
  FOR EACH ROW EXECUTE FUNCTION set_participant_bracket();

ALTER TABLE match_participants
  ALTER COLUMN bracket SET NOT NULL,
  ADD CONSTRAINT match_participants_bracket_range CHECK (bracket BETWEEN 1 AND 4);

-- ------------------------------------------------------------------
-- 2. Only the logger changes a seat's bracket
-- ------------------------------------------------------------------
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

  -- The bracket a seat was logged with is part of the result.
  IF NEW.bracket IS DISTINCT FROM OLD.bracket THEN
    RAISE EXCEPTION 'not authorized: only the match logger can change a seat''s bracket';
  END IF;

  IF NEW.is_winner IS DISTINCT FROM OLD.is_winner
     OR NEW.team     IS DISTINCT FROM OLD.team
     OR NEW.match_id IS DISTINCT FROM OLD.match_id THEN
    RAISE EXCEPTION 'not authorized: only the match creator can change the match result';
  END IF;

  RETURN NEW;
END;
$function$;

-- ------------------------------------------------------------------
-- 3. The replay reads the seat's bracket
-- ------------------------------------------------------------------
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
        mp.bracket::integer AS bracket,
        coalesce(r.rating, 1000) AS rating,
        coalesce(r.matches_played, 0) AS matches_played
      FROM match_participants mp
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

-- ------------------------------------------------------------------
-- 4. A deck's bracket no longer replays past games
-- ------------------------------------------------------------------
DROP TRIGGER IF EXISTS trg_replay_decks_update ON decks;
DROP FUNCTION IF EXISTS replay_pods_for_decks();

-- ------------------------------------------------------------------
-- 5. Grants (SECURITY DEFINER functions are re-created above)
-- ------------------------------------------------------------------
REVOKE ALL ON FUNCTION set_participant_bracket() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION enforce_participant_self_update_columns() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION _replay_pod_ratings(uuid) FROM PUBLIC, anon, authenticated;
