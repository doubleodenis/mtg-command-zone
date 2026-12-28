-- Two-Headed Dragon, team ratings, and shared Pentagram wins
--
-- 1. Two-Headed Dragon: teams of 2, usually one team against another, or
--    free-for-all between 3 or 4 teams (up to 8 players). It is its own format,
--    not the switched-off 2v2.
-- 2. Formats can say how they are rated, in formats.config:
--      rateBy: 'team'      a team is one side, playing at its average effective
--                          rating; both players win or lose the same share
--      winCredit: 'split'  when several players win, they share one win
--    Without either, a format is rated exactly as before.
-- 3. Pentagram: both neighbours can win at once (their enemies fall together),
--    which used to add rating from nothing. They now share the win.
--
-- Keep _replay_pod_ratings in step with src/lib/rating.ts.

-- ------------------------------------------------------------------
-- 1. Formats
-- ------------------------------------------------------------------
INSERT INTO formats (name, slug, min_players, max_players, has_teams, win_condition_type, config) VALUES
(
  'Two-Headed Dragon',
  '2hd',
  4,
  8,
  TRUE,
  'eliminate_team',
  '{"format": "2hd", "teamCount": null, "playersPerTeam": 2, "rateBy": "team"}'::jsonb
)
ON CONFLICT (slug) DO NOTHING;

UPDATE formats SET config = config || '{"winCredit": "split"}'::jsonb WHERE slug = 'pentagram';

-- ------------------------------------------------------------------
-- 2. The replay rates sides instead of seats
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
    SELECT m.id, m.format_id, m.played_at,
      coalesce(f.config->>'rateBy' = 'team', false) AS by_team,
      coalesce(f.config->>'winCredit' = 'split', false) AS split_win
    FROM matches m
    JOIN formats f ON f.id = m.format_id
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
        -- Who wins and loses together: the team, or the player alone.
        CASE WHEN v_match.by_team THEN coalesce(mp.team, mp.pod_player_id::text)
             ELSE mp.pod_player_id::text END AS side,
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
    -- A side plays at its players' average effective rating.
    sides AS (
      SELECT
        s.side,
        count(*) AS n,
        power(10::float8, avg(s.rating + 100 * (s.bracket - 2))::float8 / 400) AS factor,
        sum(s.rating) AS rating_sum,
        sum(s.bracket) AS bracket_sum
      FROM seats s
      GROUP BY s.side
    ),
    totals AS (
      SELECT
        count(*) AS n_sides,
        sum(d.n) AS n,
        sum(d.factor) AS factor_sum,
        sum(d.rating_sum) AS rating_sum,
        sum(d.bracket_sum) AS bracket_sum,
        (SELECT count(DISTINCT s.side) FROM seats s WHERE s.is_winner) AS n_winning_sides
      FROM sides d
    ),
    calc AS (
      SELECT
        s.*,
        CASE WHEN s.matches_played <= 20 THEN 32
             WHEN s.matches_played <= 50 THEN 24
             ELSE 16 END AS k,
        d.factor / t.factor_sum AS expected,
        CASE WHEN NOT s.is_winner THEN 0::float8
             WHEN v_match.split_win THEN 1::float8 / t.n_winning_sides
             ELSE 1::float8 END AS actual,
        (t.rating_sum - d.rating_sum)::numeric / (t.n - d.n) AS opp_rating,
        (t.bracket_sum - d.bracket_sum)::numeric / (t.n - d.n) AS opp_bracket
      FROM seats s
      JOIN sides d ON d.side = s.side
      CROSS JOIN totals t
      WHERE s.rated AND t.n_sides >= 2
    ),
    moved AS (
      SELECT c.*,
        floor(c.k * (c.actual - c.expected) + 0.5)::integer AS delta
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

REVOKE ALL ON FUNCTION _replay_pod_ratings(uuid) FROM PUBLIC, anon, authenticated;

-- ------------------------------------------------------------------
-- 3. Rate past Pentagram games with two winners again
-- ------------------------------------------------------------------
SELECT _replay_pod_ratings(p.pod_id)
FROM (
  SELECT DISTINCT m.pod_id
  FROM matches m
  JOIN formats f ON f.id = m.format_id AND f.slug = 'pentagram'
  WHERE m.pod_id IS NOT NULL
    AND (SELECT count(*) FROM match_participants mp WHERE mp.match_id = m.id AND mp.is_winner) > 1
) p;
