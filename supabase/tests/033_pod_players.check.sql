\set ON_ERROR_STOP off
-- Expected failures below must not abort the transaction: roll back each
-- failing statement on its own (implicit per-statement savepoints).
\set ON_ERROR_ROLLBACK on
\set QUIET on
BEGIN;
-- Fixture: A owns pod P, B is a member, C is a stranger, D will claim the guest "Jake".
INSERT INTO auth.users (id, instance_id, email, raw_user_meta_data, role, aud, created_at, updated_at) VALUES
  ('00000000-0000-0000-0000-0000000a0033', '00000000-0000-0000-0000-000000000000', 'a-033@example.com', '{"username":"check033a"}', 'authenticated', 'authenticated', NOW(), NOW()),
  ('00000000-0000-0000-0000-0000000b0033', '00000000-0000-0000-0000-000000000000', 'b-033@example.com', '{"username":"check033b"}', 'authenticated', 'authenticated', NOW(), NOW()),
  ('00000000-0000-0000-0000-0000000c0033', '00000000-0000-0000-0000-000000000000', 'c-033@example.com', '{"username":"check033c"}', 'authenticated', 'authenticated', NOW(), NOW()),
  ('00000000-0000-0000-0000-0000000d0033', '00000000-0000-0000-0000-000000000000', 'd-033@example.com', '{"username":"check033d"}', 'authenticated', 'authenticated', NOW(), NOW());
INSERT INTO collections (id, owner_id, name) VALUES ('00000000-0000-0000-0000-00000000f033', '00000000-0000-0000-0000-0000000a0033', 'Check 033 pod');
INSERT INTO collection_members (collection_id, user_id, role) VALUES
  ('00000000-0000-0000-0000-00000000f033', '00000000-0000-0000-0000-0000000a0033', 'owner'),
  ('00000000-0000-0000-0000-00000000f033', '00000000-0000-0000-0000-0000000b0033', 'member');
SELECT id AS fmt FROM formats WHERE slug = 'ffa' \gset

-- A logs two matches in P. Jake is a guest in both, typed two ways.
SELECT set_config('request.jwt.claims', json_build_object('sub', '00000000-0000-0000-0000-0000000a0033', 'role', 'authenticated')::text, true) AS _jwt \gset
SET LOCAL ROLE authenticated;
INSERT INTO matches (id, format_id, created_by, played_at, pod_id) VALUES
  ('00000000-0000-0000-0000-0000000e1033', :'fmt', '00000000-0000-0000-0000-0000000a0033', NOW() - interval '1 day', '00000000-0000-0000-0000-00000000f033'),
  ('00000000-0000-0000-0000-0000000e2033', :'fmt', '00000000-0000-0000-0000-0000000a0033', NOW(), '00000000-0000-0000-0000-00000000f033');
INSERT INTO match_participants (id, match_id, user_id, placeholder_name, guest_commander_name, is_winner) VALUES
  ('00000000-0000-0000-0000-0000000001a1', '00000000-0000-0000-0000-0000000e1033', '00000000-0000-0000-0000-0000000a0033', NULL, NULL, true),
  ('00000000-0000-0000-0000-0000000001a2', '00000000-0000-0000-0000-0000000e1033', NULL, 'Jake', 'Krenko, Mob Boss', false),
  ('00000000-0000-0000-0000-0000000001a3', '00000000-0000-0000-0000-0000000e1033', '00000000-0000-0000-0000-0000000b0033', NULL, NULL, false),
  ('00000000-0000-0000-0000-0000000002a1', '00000000-0000-0000-0000-0000000e2033', '00000000-0000-0000-0000-0000000a0033', NULL, NULL, false),
  ('00000000-0000-0000-0000-0000000002a2', '00000000-0000-0000-0000-0000000e2033', NULL, ' jake ', 'Edgar Markov', true);
RESET ROLE;
-- Expect: players=3 guests=1 jake_matches=2 jake_commander=Edgar Markov
SELECT 'players=' || count(*) || ' guests=' || count(*) FILTER (WHERE user_id IS NULL)
       || ' jake_matches=' || (SELECT count(*) FROM match_participants mp JOIN pod_players g ON g.id = mp.pod_player_id
                               WHERE g.collection_id = '00000000-0000-0000-0000-00000000f033' AND g.user_id IS NULL)
       || ' jake_commander=' || max(default_commander_name)
  FROM pod_players WHERE collection_id = '00000000-0000-0000-0000-00000000f033';
SELECT id AS jake FROM pod_players WHERE collection_id = '00000000-0000-0000-0000-00000000f033' AND user_id IS NULL \gset

SELECT set_config('request.jwt.claims', json_build_object('sub', '00000000-0000-0000-0000-0000000c0033', 'role', 'authenticated')::text, true) AS _jwt \gset
SET LOCAL ROLE authenticated;
-- 1. Expect ERROR: stranger C logs a match in pod P.
INSERT INTO matches (format_id, created_by, played_at, pod_id) VALUES (:'fmt', '00000000-0000-0000-0000-0000000c0033', NOW(), '00000000-0000-0000-0000-00000000f033');
-- 2. Expect no change (C can't see the slot): C writes themselves into Jake's slot (the old "Claim This Slot" write).
UPDATE match_participants SET user_id = '00000000-0000-0000-0000-0000000c0033', placeholder_name = NULL
 WHERE id = '00000000-0000-0000-0000-0000000001a2';
-- 3. Expect no change: C asks for a claim on Jake's slot (the old name-search request).
UPDATE match_participants SET claimed_by = '00000000-0000-0000-0000-0000000c0033', claim_status = 'pending'
 WHERE id = '00000000-0000-0000-0000-0000000001a2';
RESET ROLE;
-- Expect: slot_untouched=true
SELECT 'slot_untouched=' || (user_id IS NULL AND claimed_by IS NULL AND claim_status = 'none')
  FROM match_participants WHERE id = '00000000-0000-0000-0000-0000000001a2';
SET LOCAL ROLE authenticated;
-- 4. Expect ERROR: C asks for Jake's invite link.
SELECT get_or_create_pod_player_invite(:'jake');
-- 5. Expect: personal_pod_same=true personal=true
SELECT get_or_create_personal_pod() AS personal \gset
SELECT 'personal_pod_same=' || (get_or_create_personal_pod() = :'personal')
       || ' personal=' || (SELECT is_personal FROM collections WHERE id = :'personal');

-- B (a member) gets Jake's invite link.
SELECT set_config('request.jwt.claims', json_build_object('sub', '00000000-0000-0000-0000-0000000b0033', 'role', 'authenticated')::text, true) AS _jwt \gset
SELECT get_or_create_pod_player_invite(:'jake') AS token \gset
-- Expect: same_token=true
SELECT 'same_token=' || (get_or_create_pod_player_invite(:'jake') = :'token');

-- D opens the link and claims Jake.
SELECT set_config('request.jwt.claims', json_build_object('sub', '00000000-0000-0000-0000-0000000d0033', 'role', 'authenticated')::text, true) AS _jwt \gset
-- Expect: invite=Jake matches=2 commanders={"Edgar Markov","Krenko, Mob Boss"} claimed=false in_pod=false
SELECT 'invite=' || display_name || ' matches=' || match_count || ' commanders=' || commander_names::text
       || ' claimed=' || is_claimed || ' in_pod=' || already_in_pod
  FROM get_pod_player_invite(:'token');
-- Expect: claimed_pod=true
SELECT 'claimed_pod=' || (claim_pod_player(:'token') = '00000000-0000-0000-0000-00000000f033');
-- 6. Expect ERROR: the link only works once.
SELECT claim_pod_player(:'token');
RESET ROLE;
-- Expect: slots_to_d=2 confirmed=2 decks=2 member=true guests_left=0 invites_left=0
SELECT 'slots_to_d=' || count(*) FILTER (WHERE mp.user_id = '00000000-0000-0000-0000-0000000d0033' AND mp.placeholder_name IS NULL AND mp.pod_player_id = :'jake')
       || ' confirmed=' || count(*) FILTER (WHERE mp.participant_status = 'confirmed' AND mp.deck_id IS NOT NULL)
       || ' decks=' || (SELECT count(*) FROM decks WHERE owner_id = '00000000-0000-0000-0000-0000000d0033')
       || ' member=' || EXISTS (SELECT 1 FROM collection_members WHERE collection_id = '00000000-0000-0000-0000-00000000f033' AND user_id = '00000000-0000-0000-0000-0000000d0033')
       || ' guests_left=' || (SELECT count(*) FROM pod_players WHERE collection_id = '00000000-0000-0000-0000-00000000f033' AND user_id IS NULL)
       || ' invites_left=' || (SELECT count(*) FROM pod_player_invites WHERE pod_player_id = :'jake')
  FROM match_participants mp WHERE mp.id IN ('00000000-0000-0000-0000-0000000001a2', '00000000-0000-0000-0000-0000000002a2');
-- Merge: B already plays in P. Guest Sam (match 2, no B) merges into B's player;
-- guest Tom sat next to B in match 1, so B can't claim him.
SELECT set_config('request.jwt.claims', json_build_object('sub', '00000000-0000-0000-0000-0000000a0033', 'role', 'authenticated')::text, true) AS _jwt \gset
SET LOCAL ROLE authenticated;
INSERT INTO match_participants (id, match_id, user_id, placeholder_name, is_winner) VALUES
  ('00000000-0000-0000-0000-0000000002a3', '00000000-0000-0000-0000-0000000e2033', NULL, 'Sam', false),
  ('00000000-0000-0000-0000-0000000001a4', '00000000-0000-0000-0000-0000000e1033', NULL, 'Tom', false);
RESET ROLE;
SELECT id AS sam FROM pod_players WHERE collection_id = '00000000-0000-0000-0000-00000000f033' AND display_name = 'Sam' \gset
SELECT id AS tom FROM pod_players WHERE collection_id = '00000000-0000-0000-0000-00000000f033' AND display_name = 'Tom' \gset
SELECT id AS b_player FROM pod_players WHERE collection_id = '00000000-0000-0000-0000-00000000f033' AND user_id = '00000000-0000-0000-0000-0000000b0033' \gset
SELECT set_config('request.jwt.claims', json_build_object('sub', '00000000-0000-0000-0000-0000000a0033', 'role', 'authenticated')::text, true) AS _jwt \gset
SET LOCAL ROLE authenticated;
SELECT get_or_create_pod_player_invite(:'sam') AS sam_token \gset
SELECT get_or_create_pod_player_invite(:'tom') AS tom_token \gset
SELECT set_config('request.jwt.claims', json_build_object('sub', '00000000-0000-0000-0000-0000000b0033', 'role', 'authenticated')::text, true) AS _jwt \gset
-- 7. Expect ERROR: B and Tom both played in match 1.
SELECT claim_pod_player(:'tom_token');
-- Expect: sam_in_pod=true sam_claimed=true
SELECT 'sam_in_pod=' || already_in_pod FROM get_pod_player_invite(:'sam_token');
SELECT 'sam_claimed=' || (claim_pod_player(:'sam_token') IS NOT NULL);
RESET ROLE;
-- Expect: sam_slot_to_b=true sam_row_gone=true
SELECT 'sam_slot_to_b=' || (user_id = '00000000-0000-0000-0000-0000000b0033' AND pod_player_id = :'b_player')
       || ' sam_row_gone=' || NOT EXISTS (SELECT 1 FROM pod_players WHERE id = :'sam')
  FROM match_participants WHERE id = '00000000-0000-0000-0000-0000000002a3';
ROLLBACK;
