\set ON_ERROR_STOP off
-- Expected failures below must not abort the transaction: roll back each
-- failing statement on its own (implicit per-statement savepoints).
\set ON_ERROR_ROLLBACK on
\set QUIET on
BEGIN;
-- Fixture: A owns pods P (confirmation off), R (confirmation on) and
-- S (members' matches need A's approval). B is a member of all three.
-- C is a stranger.
INSERT INTO auth.users (id, instance_id, email, raw_user_meta_data, role, aud, created_at, updated_at) VALUES
  ('00000000-0000-0000-0000-0000000a0034', '00000000-0000-0000-0000-000000000000', 'a-034@example.com', '{"username":"check034a"}', 'authenticated', 'authenticated', NOW(), NOW()),
  ('00000000-0000-0000-0000-0000000b0034', '00000000-0000-0000-0000-000000000000', 'b-034@example.com', '{"username":"check034b"}', 'authenticated', 'authenticated', NOW(), NOW()),
  ('00000000-0000-0000-0000-0000000c0034', '00000000-0000-0000-0000-000000000000', 'c-034@example.com', '{"username":"check034c"}', 'authenticated', 'authenticated', NOW(), NOW());
INSERT INTO collections (id, owner_id, name, require_confirmation, match_add_permission, is_public) VALUES
  ('00000000-0000-0000-0000-00000000f034', '00000000-0000-0000-0000-0000000a0034', 'Check 034 pod P', false, 'any_member', false),
  ('00000000-0000-0000-0000-00000000f134', '00000000-0000-0000-0000-0000000a0034', 'Check 034 pod R', true, 'any_member', false),
  ('00000000-0000-0000-0000-00000000f234', '00000000-0000-0000-0000-0000000a0034', 'Check 034 pod S', false, 'any_member_approval_required', false);
INSERT INTO collection_members (collection_id, user_id, role) VALUES
  ('00000000-0000-0000-0000-00000000f034', '00000000-0000-0000-0000-0000000a0034', 'owner'),
  ('00000000-0000-0000-0000-00000000f034', '00000000-0000-0000-0000-0000000b0034', 'member'),
  ('00000000-0000-0000-0000-00000000f134', '00000000-0000-0000-0000-0000000a0034', 'owner'),
  ('00000000-0000-0000-0000-00000000f134', '00000000-0000-0000-0000-0000000b0034', 'member'),
  ('00000000-0000-0000-0000-00000000f234', '00000000-0000-0000-0000-0000000a0034', 'owner'),
  ('00000000-0000-0000-0000-00000000f234', '00000000-0000-0000-0000-0000000b0034', 'member');
INSERT INTO decks (id, owner_id, commander_name, deck_name, bracket) VALUES
  ('00000000-0000-0000-0000-0000000da034', '00000000-0000-0000-0000-0000000a0034', 'Atraxa', 'Atraxa', 2),
  ('00000000-0000-0000-0000-0000000db034', '00000000-0000-0000-0000-0000000b0034', 'Kinnan', 'Kinnan', 4);
SELECT id AS ffa FROM formats WHERE slug = 'ffa' \gset
SELECT id AS duel FROM formats WHERE slug = '1v1' \gset

-- A logs an FFA game in P: A wins, B and the guest Jake lose. Everyone has
-- bracket 2 (Jake has no deck), so each expects a third of the win.
SELECT set_config('request.jwt.claims', json_build_object('sub', '00000000-0000-0000-0000-0000000a0034', 'role', 'authenticated')::text, true) AS _jwt \gset
SET LOCAL ROLE authenticated;
INSERT INTO matches (id, format_id, created_by, played_at, pod_id) VALUES
  ('00000000-0000-0000-0000-0000000e1034', :'ffa', '00000000-0000-0000-0000-0000000a0034', NOW() - interval '3 days', '00000000-0000-0000-0000-00000000f034');
INSERT INTO match_participants (match_id, user_id, placeholder_name, deck_id, is_winner) VALUES
  ('00000000-0000-0000-0000-0000000e1034', '00000000-0000-0000-0000-0000000a0034', NULL, '00000000-0000-0000-0000-0000000da034', true),
  ('00000000-0000-0000-0000-0000000e1034', '00000000-0000-0000-0000-0000000b0034', NULL, NULL, false),
  ('00000000-0000-0000-0000-0000000e1034', NULL, 'Jake', NULL, false);
-- Expect: before_approval=0 (the game isn't on the pod's list yet)
SELECT 'before_approval=' || count(*) FROM pod_ratings WHERE collection_id = '00000000-0000-0000-0000-00000000f034';
INSERT INTO collection_matches (collection_id, match_id, added_by) VALUES
  ('00000000-0000-0000-0000-00000000f034', '00000000-0000-0000-0000-0000000e1034', '00000000-0000-0000-0000-0000000a0034');
RESET ROLE;
SELECT id AS pa FROM pod_players WHERE collection_id = '00000000-0000-0000-0000-00000000f034' AND user_id = '00000000-0000-0000-0000-0000000a0034' \gset
SELECT id AS pb FROM pod_players WHERE collection_id = '00000000-0000-0000-0000-00000000f034' AND user_id = '00000000-0000-0000-0000-0000000b0034' \gset
SELECT id AS pj FROM pod_players WHERE collection_id = '00000000-0000-0000-0000-00000000f034' AND user_id IS NULL \gset
-- Expect: all_confirmed=true pending_notes=0 ffa: a=1021 b=989 jake=989
SELECT 'all_confirmed=' || bool_and(confirmed_at IS NOT NULL)
       || ' pending_notes=' || (SELECT count(*) FROM notifications WHERE entity_id = '00000000-0000-0000-0000-0000000e1034')
  FROM match_participants WHERE match_id = '00000000-0000-0000-0000-0000000e1034' AND user_id IS NOT NULL;
SELECT 'ffa: a=' || max(rating) FILTER (WHERE pod_player_id = :'pa')
       || ' b=' || max(rating) FILTER (WHERE pod_player_id = :'pb')
       || ' jake=' || max(rating) FILTER (WHERE pod_player_id = :'pj')
  FROM pod_ratings WHERE format_id = :'ffa';

-- A beats B in a 1v1 in P. B's deck is bracket 4, so B plays at 1200 and
-- A expects 0.24 of the win: A +24, B -24 (same example as the unit test).
SET LOCAL ROLE authenticated;
INSERT INTO matches (id, format_id, created_by, played_at, pod_id) VALUES
  ('00000000-0000-0000-0000-0000000e2034', :'duel', '00000000-0000-0000-0000-0000000a0034', NOW() - interval '2 days', '00000000-0000-0000-0000-00000000f034');
INSERT INTO match_participants (match_id, user_id, deck_id, is_winner) VALUES
  ('00000000-0000-0000-0000-0000000e2034', '00000000-0000-0000-0000-0000000a0034', '00000000-0000-0000-0000-0000000da034', true),
  ('00000000-0000-0000-0000-0000000e2034', '00000000-0000-0000-0000-0000000b0034', '00000000-0000-0000-0000-0000000db034', false);
INSERT INTO collection_matches (collection_id, match_id, added_by) VALUES
  ('00000000-0000-0000-0000-00000000f034', '00000000-0000-0000-0000-0000000e2034', '00000000-0000-0000-0000-0000000a0034');
RESET ROLE;
-- Expect: duel: a=1024 b=976 k=32 opp_bracket_a=4.00
SELECT 'duel: a=' || max(rating_after) FILTER (WHERE pod_player_id = :'pa')
       || ' b=' || max(rating_after) FILTER (WHERE pod_player_id = :'pb')
       || ' k=' || max(k_factor)
       || ' opp_bracket_a=' || max(opponent_avg_bracket) FILTER (WHERE pod_player_id = :'pa')
  FROM pod_rating_history WHERE match_id = '00000000-0000-0000-0000-0000000e2034';
-- Combined = games-weighted average of format ratings: (1021 + 1024) / 2.
-- Expect: combined_a=1023 games_a=2 wins_a=2 combined_jake=989
SELECT 'combined_a=' || max(rating) FILTER (WHERE pod_player_id = :'pa')
       || ' games_a=' || max(matches_played) FILTER (WHERE pod_player_id = :'pa')
       || ' wins_a=' || max(wins) FILTER (WHERE pod_player_id = :'pa')
       || ' combined_jake=' || max(rating) FILTER (WHERE pod_player_id = :'pj')
  FROM pod_player_ratings WHERE collection_id = '00000000-0000-0000-0000-00000000f034';

-- B lowers their deck to bracket 2: the 1v1 becomes an even game, A +16.
UPDATE decks SET bracket = 2 WHERE id = '00000000-0000-0000-0000-0000000db034';
-- Expect: after_bracket: duel_a=1016 combined_a=1019
SELECT 'after_bracket: duel_a=' || (SELECT rating FROM pod_ratings WHERE pod_player_id = :'pa' AND format_id = :'duel')
       || ' combined_a=' || (SELECT rating FROM pod_player_ratings WHERE pod_player_id = :'pa');

-- Moving the 1v1 before the FFA changes nothing for the FFA (other format).
-- Deleting the FFA game leaves only the 1v1.
DELETE FROM matches WHERE id = '00000000-0000-0000-0000-0000000e1034';
-- Expect: after_delete: ffa_rows=0 combined_a=1016 jake_rows=0
SELECT 'after_delete: ffa_rows=' || (SELECT count(*) FROM pod_ratings WHERE format_id = :'ffa' AND collection_id = '00000000-0000-0000-0000-00000000f034')
       || ' combined_a=' || (SELECT rating FROM pod_player_ratings WHERE pod_player_id = :'pa')
       || ' jake_rows=' || (SELECT count(*) FROM pod_player_ratings WHERE pod_player_id = :'pj');

-- Pod R asks for confirmation: A logs a 1v1 that B wins.
SET LOCAL ROLE authenticated;
INSERT INTO matches (id, format_id, created_by, played_at, pod_id) VALUES
  ('00000000-0000-0000-0000-0000000e3034', :'duel', '00000000-0000-0000-0000-0000000a0034', NOW() - interval '1 day', '00000000-0000-0000-0000-00000000f134'),
  ('00000000-0000-0000-0000-0000000e4034', :'duel', '00000000-0000-0000-0000-0000000a0034', NOW(), '00000000-0000-0000-0000-00000000f134');
INSERT INTO match_participants (match_id, user_id, is_winner) VALUES
  ('00000000-0000-0000-0000-0000000e3034', '00000000-0000-0000-0000-0000000a0034', false),
  ('00000000-0000-0000-0000-0000000e3034', '00000000-0000-0000-0000-0000000b0034', true),
  ('00000000-0000-0000-0000-0000000e4034', '00000000-0000-0000-0000-0000000a0034', true),
  ('00000000-0000-0000-0000-0000000e4034', '00000000-0000-0000-0000-0000000b0034', false);
INSERT INTO collection_matches (collection_id, match_id, added_by) VALUES
  ('00000000-0000-0000-0000-00000000f134', '00000000-0000-0000-0000-0000000e3034', '00000000-0000-0000-0000-0000000a0034'),
  ('00000000-0000-0000-0000-00000000f134', '00000000-0000-0000-0000-0000000e4034', '00000000-0000-0000-0000-0000000a0034');
RESET ROLE;
-- Only A's seats count until B confirms; A still moves against B.
-- Expect: r_pending: b_waiting=2 b_notes=2 a_history=2 b_history=0
SELECT 'r_pending: b_waiting=' || (SELECT count(*) FROM match_participants WHERE user_id = '00000000-0000-0000-0000-0000000b0034' AND match_id IN ('00000000-0000-0000-0000-0000000e3034', '00000000-0000-0000-0000-0000000e4034') AND confirmed_at IS NULL)
       || ' b_notes=' || (SELECT count(*) FROM notifications WHERE recipient_id = '00000000-0000-0000-0000-0000000b0034' AND type = 'match_pending_confirmation')
       || ' a_history=' || count(*) FILTER (WHERE pp.user_id = '00000000-0000-0000-0000-0000000a0034')
       || ' b_history=' || count(*) FILTER (WHERE pp.user_id = '00000000-0000-0000-0000-0000000b0034')
  FROM pod_rating_history h JOIN pod_players pp ON pp.id = h.pod_player_id
  WHERE h.collection_id = '00000000-0000-0000-0000-00000000f134';
-- B confirms the first game.
SELECT set_config('request.jwt.claims', json_build_object('sub', '00000000-0000-0000-0000-0000000b0034', 'role', 'authenticated')::text, true) AS _jwt \gset
SET LOCAL ROLE authenticated;
UPDATE match_participants SET confirmed_at = NOW(), participant_status = 'confirmed'
 WHERE match_id = '00000000-0000-0000-0000-0000000e3034' AND user_id = '00000000-0000-0000-0000-0000000b0034';
RESET ROLE;
-- Expect: r_confirmed: b_history=1
SELECT 'r_confirmed: b_history=' || count(*)
  FROM pod_rating_history h JOIN pod_players pp ON pp.id = h.pod_player_id
  WHERE h.collection_id = '00000000-0000-0000-0000-00000000f134' AND pp.user_id = '00000000-0000-0000-0000-0000000b0034';
-- A switches confirmation off: B's other seat counts and its request goes.
UPDATE collections SET require_confirmation = false WHERE id = '00000000-0000-0000-0000-00000000f134';
-- Expect: r_off: b_waiting=0 b_history=2 b_notes=0
SELECT 'r_off: b_waiting=' || (SELECT count(*) FROM match_participants WHERE user_id = '00000000-0000-0000-0000-0000000b0034' AND confirmed_at IS NULL AND match_id IN ('00000000-0000-0000-0000-0000000e3034', '00000000-0000-0000-0000-0000000e4034'))
       || ' b_history=' || (SELECT count(*) FROM pod_rating_history h JOIN pod_players pp ON pp.id = h.pod_player_id WHERE h.collection_id = '00000000-0000-0000-0000-00000000f134' AND pp.user_id = '00000000-0000-0000-0000-0000000b0034')
       || ' b_notes=' || (SELECT count(*) FROM notifications WHERE recipient_id = '00000000-0000-0000-0000-0000000b0034' AND type = 'match_pending_confirmation' AND entity_id IN ('00000000-0000-0000-0000-0000000e3034', '00000000-0000-0000-0000-0000000e4034'));

-- Pod S needs approval: B logs a game.
SET LOCAL ROLE authenticated;
INSERT INTO matches (id, format_id, created_by, played_at, pod_id) VALUES
  ('00000000-0000-0000-0000-0000000e5034', :'duel', '00000000-0000-0000-0000-0000000b0034', NOW(), '00000000-0000-0000-0000-00000000f234');
INSERT INTO match_participants (match_id, user_id, is_winner) VALUES
  ('00000000-0000-0000-0000-0000000e5034', '00000000-0000-0000-0000-0000000a0034', false),
  ('00000000-0000-0000-0000-0000000e5034', '00000000-0000-0000-0000-0000000b0034', true);
INSERT INTO collection_matches (collection_id, match_id, added_by, approval_status) VALUES
  ('00000000-0000-0000-0000-00000000f234', '00000000-0000-0000-0000-0000000e5034', '00000000-0000-0000-0000-0000000b0034', 'pending');
RESET ROLE;
-- Expect: s_pending: owner_notes=1 rated=0
SELECT 's_pending: owner_notes=' || (SELECT count(*) FROM notifications WHERE recipient_id = '00000000-0000-0000-0000-0000000a0034' AND type = 'match_pending_approval' AND entity_id = '00000000-0000-0000-0000-0000000e5034')
       || ' rated=' || (SELECT count(*) FROM pod_rating_history WHERE match_id = '00000000-0000-0000-0000-0000000e5034');
SELECT set_config('request.jwt.claims', json_build_object('sub', '00000000-0000-0000-0000-0000000a0034', 'role', 'authenticated')::text, true) AS _jwt \gset
SET LOCAL ROLE authenticated;
UPDATE collection_matches SET approval_status = 'approved'
 WHERE collection_id = '00000000-0000-0000-0000-00000000f234' AND match_id = '00000000-0000-0000-0000-0000000e5034';
RESET ROLE;
-- Expect: s_approved: owner_notes=0 rated=2
SELECT 's_approved: owner_notes=' || (SELECT count(*) FROM notifications WHERE type = 'match_pending_approval' AND entity_id = '00000000-0000-0000-0000-0000000e5034')
       || ' rated=' || (SELECT count(*) FROM pod_rating_history WHERE match_id = '00000000-0000-0000-0000-0000000e5034');

-- Visibility and writes.
SELECT set_config('request.jwt.claims', json_build_object('sub', '00000000-0000-0000-0000-0000000c0034', 'role', 'authenticated')::text, true) AS _jwt \gset
SET LOCAL ROLE authenticated;
-- Expect: stranger_sees=0
SELECT 'stranger_sees=' || count(*) FROM pod_ratings WHERE collection_id = '00000000-0000-0000-0000-00000000f034';
-- 1. Expect ERROR: a player writes a rating.
INSERT INTO pod_ratings (pod_player_id, collection_id, format_id, rating) VALUES (:'pa', '00000000-0000-0000-0000-00000000f034', :'duel', 3000);
RESET ROLE;
-- Only the service role runs the nightly replay. (Checked by privilege:
-- calling a locked-down function as a player crashes the local Postgres
-- image's backend, for any such function, not just this one.)
-- Expect: replay_rights: authenticated=false anon=false service=true
SELECT 'replay_rights: authenticated=' || has_function_privilege('authenticated', 'replay_all_pod_ratings(boolean, text)', 'EXECUTE')
       || ' anon=' || has_function_privilege('anon', 'replay_all_pod_ratings(boolean, text)', 'EXECUTE')
       || ' service=' || has_function_privilege('service_role', 'replay_all_pod_ratings(boolean, text)', 'EXECUTE');
SELECT set_config('request.jwt.claims', json_build_object('sub', '00000000-0000-0000-0000-0000000b0034', 'role', 'authenticated')::text, true) AS _jwt \gset
SET LOCAL ROLE authenticated;
-- Expect: member_sees=2
SELECT 'member_sees=' || count(*) FROM pod_ratings WHERE collection_id = '00000000-0000-0000-0000-00000000f034';
RESET ROLE;

-- The nightly replay finds nothing to fix when the triggers kept up, and a
-- dry run writes nothing even when something drifted.
SELECT set_config('request.jwt.claims', '', true) AS _jwt \gset
UPDATE pod_ratings SET rating = 5000 WHERE pod_player_id = :'pa' AND format_id = :'duel';
-- Expect: dry: changed=1 still_5000=true
SELECT 'dry: changed=' || (replay_all_pod_ratings(true)->>'changed')
       || ' still_5000=' || ((SELECT rating FROM pod_ratings WHERE pod_player_id = :'pa' AND format_id = :'duel') = 5000);
-- Expect: real: changed=1
SELECT 'real: changed=' || (replay_all_pod_ratings(false, 'check')->>'changed');
-- Expect: fixed=1016 again=0 logged=true
SELECT 'fixed=' || (SELECT rating FROM pod_ratings WHERE pod_player_id = :'pa' AND format_id = :'duel')
       || ' again=' || (replay_all_pod_ratings(true)->>'changed')
       || ' logged=' || EXISTS (SELECT 1 FROM recalculation_log WHERE triggered_by = 'check');

-- Removed: global ratings, claim columns, the unsent notification types.
-- Expect: removed=true
SELECT 'removed=' || (
  to_regclass('public.ratings') IS NULL
  AND to_regclass('public.rating_history') IS NULL
  AND NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'match_participants' AND column_name IN ('claimed_by', 'claim_status'))
  AND NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'matches' AND column_name IN ('is_dirty', 'ratings_applied_at', 'last_recalculated_at'))
  AND NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'collections' AND column_name = 'auto_approve_members')
  AND NOT ('claim_available' = ANY (enum_range(NULL::notification_type)::text[]))
  AND NOT EXISTS (SELECT 1 FROM formats WHERE slug IN ('2v2', '3v3'))
  AND NOT EXISTS (SELECT 1 FROM pg_proc WHERE proname IN ('auto_confirm_collection_members', 'mark_collection_matches_dirty', 'apply_rating_replay', 'get_leaderboard'))
);
ROLLBACK;
