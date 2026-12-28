\set QUIET on
BEGIN;
-- One pod of eight guests. Guests are always rated, and with no deck every
-- seat plays at bracket 2.
INSERT INTO auth.users (id, instance_id, email, raw_user_meta_data, role, aud, created_at, updated_at) VALUES
  ('00000000-0000-0000-0000-0000000a0042', '00000000-0000-0000-0000-000000000000', 'a-042@example.com', '{"username":"check042a"}', 'authenticated', 'authenticated', NOW(), NOW());
INSERT INTO collections (id, owner_id, name) VALUES
  ('00000000-0000-0000-0000-00000000f042', '00000000-0000-0000-0000-0000000a0042', 'Check 042 pod');
SELECT id AS dragon FROM formats WHERE slug = '2hd' AND is_active \gset
SELECT id AS penta FROM formats WHERE slug = 'pentagram' \gset

INSERT INTO matches (id, format_id, created_by, played_at, pod_id) VALUES
  ('00000000-0000-0000-0000-0000000e1042', :'dragon', '00000000-0000-0000-0000-0000000a0042', NOW() - interval '4 days', '00000000-0000-0000-0000-00000000f042'),
  ('00000000-0000-0000-0000-0000000e2042', :'dragon', '00000000-0000-0000-0000-0000000a0042', NOW() - interval '3 days', '00000000-0000-0000-0000-00000000f042'),
  ('00000000-0000-0000-0000-0000000e3042', :'penta', '00000000-0000-0000-0000-0000000a0042', NOW() - interval '2 days', '00000000-0000-0000-0000-00000000f042');
-- Game 1: team A (g1, g2) beats B (g3, g4). Game 2: four teams, D (g7, g8)
-- wins. Game 3: Pentagram, neighbours g1 and g2 win together.
INSERT INTO match_participants (match_id, placeholder_name, team, is_winner)
SELECT '00000000-0000-0000-0000-0000000e1042', 'g' || i, chr(65 + (i - 1) / 2), i <= 2 FROM generate_series(1, 4) i;
INSERT INTO match_participants (match_id, placeholder_name, team, is_winner)
SELECT '00000000-0000-0000-0000-0000000e2042', 'g' || i, chr(65 + (i - 1) / 2), i >= 7 FROM generate_series(1, 8) i;
INSERT INTO match_participants (match_id, placeholder_name, is_winner)
SELECT '00000000-0000-0000-0000-0000000e3042', 'g' || i, i <= 2 FROM generate_series(1, 5) i;
INSERT INTO collection_matches (collection_id, match_id, added_by)
SELECT '00000000-0000-0000-0000-00000000f042', id, '00000000-0000-0000-0000-0000000a0042' FROM matches
WHERE pod_id = '00000000-0000-0000-0000-00000000f042';

-- Expect: one_v_one=g1:16,g2:16,g3:-16,g4:-16
SELECT 'one_v_one=' || string_agg(pp.display_name || ':' || h.delta, ',' ORDER BY pp.display_name)
FROM pod_rating_history h JOIN pod_players pp ON pp.id = h.pod_player_id WHERE h.match_id = '00000000-0000-0000-0000-0000000e1042';
-- Game 2 starts from 1016/1016, 984/984, 1000, 1000. Opponents leave out the teammate.
-- Expect: four_teams=g1:-9,g2:-9,g3:-7,g4:-7,g5:-8,g6:-8,g7:24,g8:24 opp_g1=994.67
SELECT 'four_teams=' || string_agg(pp.display_name || ':' || h.delta, ',' ORDER BY pp.display_name)
       || ' opp_g1=' || max(h.opponent_avg_rating) FILTER (WHERE pp.display_name = 'g1')
FROM pod_rating_history h JOIN pod_players pp ON pp.id = h.pod_player_id WHERE h.match_id = '00000000-0000-0000-0000-0000000e2042';
-- Expect: shared_win=g1:10,g2:10,g3:-6,g4:-6,g5:-6
SELECT 'shared_win=' || string_agg(pp.display_name || ':' || h.delta, ',' ORDER BY pp.display_name)
FROM pod_rating_history h JOIN pod_players pp ON pp.id = h.pod_player_id WHERE h.match_id = '00000000-0000-0000-0000-0000000e3042';
ROLLBACK;
