-- Checks migration 032 on its own. Migration 033 replaces claim requests and
-- approval with pod invite links, so steps 4 and 5 fail once 033 is applied;
-- 033_pod_players.check.sql covers the rules from then on.
\set ON_ERROR_STOP off
-- Expected failures below must not abort the transaction: roll back each
-- failing statement on its own (implicit per-statement savepoints).
\set ON_ERROR_ROLLBACK on
BEGIN;
-- Fixture: logger A, stranger C; a match logged by A with guests "Jake" and "Sam".
SELECT id AS a FROM profiles ORDER BY created_at LIMIT 1 OFFSET 0 \gset
INSERT INTO auth.users (id, instance_id, email, raw_user_meta_data, role, aud, created_at, updated_at)
VALUES ('00000000-0000-0000-0000-0000000c0032', '00000000-0000-0000-0000-000000000000', 'check-032@example.com',
        '{"username":"check032"}', 'authenticated', 'authenticated', NOW(), NOW());
SELECT id AS fmt FROM formats WHERE slug = 'ffa' \gset
INSERT INTO matches (id, format_id, created_by, played_at) VALUES ('00000000-0000-0000-0000-00000000e032', :'fmt', :'a', NOW());
INSERT INTO match_participants (id, match_id, user_id, placeholder_name, guest_commander_name, is_winner) VALUES
  ('00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-00000000e032', :'a', NULL, NULL, true),
  ('00000000-0000-0000-0000-0000000000a2', '00000000-0000-0000-0000-00000000e032', NULL, 'Jake', 'Krenko, Mob Boss', false),
  ('00000000-0000-0000-0000-0000000000a3', '00000000-0000-0000-0000-00000000e032', NULL, 'Sam', NULL, false);

SELECT set_config('request.jwt.claims', json_build_object('sub', '00000000-0000-0000-0000-0000000c0032', 'role', 'authenticated')::text, true);
SET LOCAL ROLE authenticated;
-- 1. Expect ERROR: C writes themselves straight into Jake's slot (the old "Claim This Slot" write).
UPDATE match_participants SET user_id = '00000000-0000-0000-0000-0000000c0032', claimed_by = '00000000-0000-0000-0000-0000000c0032',
  claim_status = 'approved', placeholder_name = NULL
 WHERE id = '00000000-0000-0000-0000-0000000000a2' AND user_id IS NULL;
-- 2. Expect ERROR: C marks a claim approved without taking the slot.
UPDATE match_participants SET claimed_by = '00000000-0000-0000-0000-0000000c0032', claim_status = 'approved'
 WHERE id = '00000000-0000-0000-0000-0000000000a2';
-- 3. Expect ERROR: C renames a guest or changes its commander.
UPDATE match_participants SET guest_commander_name = 'Atraxa' WHERE id = '00000000-0000-0000-0000-0000000000a2';
-- 4. Expect success: C requests Sam's slot (pending, in their own name).
UPDATE match_participants SET claimed_by = '00000000-0000-0000-0000-0000000c0032', claim_status = 'pending'
 WHERE id = '00000000-0000-0000-0000-0000000000a3' AND user_id IS NULL;
RESET ROLE;
-- Expect: jake user=null status=none commander=Krenko, Mob Boss / sam user=null status=pending
SELECT lower(placeholder_name) || ' user=' || coalesce(user_id::text, 'null') || ' status=' || claim_status
       || coalesce(' commander=' || guest_commander_name, '')
  FROM match_participants WHERE match_id = '00000000-0000-0000-0000-00000000e032' AND user_id IS NULL ORDER BY placeholder_name;

-- 5. Expect success: logger A approves Sam's claim (approveSlotClaim).
SELECT set_config('request.jwt.claims', json_build_object('sub', :'a', 'role', 'authenticated')::text, true);
SET LOCAL ROLE authenticated;
UPDATE match_participants SET user_id = claimed_by, claim_status = 'approved', placeholder_name = NULL
 WHERE id = '00000000-0000-0000-0000-0000000000a3';
RESET ROLE;
-- Expect: approved_to_c=true
SELECT 'approved_to_c=' || (user_id = '00000000-0000-0000-0000-0000000c0032')
  FROM match_participants WHERE id = '00000000-0000-0000-0000-0000000000a3';
ROLLBACK;
