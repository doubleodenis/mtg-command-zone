-- Checks for migration 041. Every line should print "ok".
BEGIN;
SET client_min_messages = warning;

CREATE FUNCTION pg_temp.refused(p_sql TEXT, p_expect TEXT) RETURNS TEXT LANGUAGE plpgsql AS $$
BEGIN
  EXECUTE p_sql;
  RETURN 'FAIL: allowed ' || p_expect;
EXCEPTION WHEN OTHERS THEN
  RETURN CASE WHEN SQLERRM LIKE '%' || p_expect || '%' THEN 'ok' ELSE 'FAIL: ' || SQLERRM END;
END $$;

INSERT INTO auth.users (id, email, raw_user_meta_data) VALUES
  ('aaaaaaaa-0000-0000-0000-000000000001', 'same.name@one.test', '{"avatar_url":"https://evil.test/x.png"}'),
  ('aaaaaaaa-0000-0000-0000-000000000002', 'same.name@two.test', '{"username":"Bad Name!"}'),
  ('aaaaaaaa-0000-0000-0000-000000000003', 'third@two.test', '{"avatar_url":"https://lh3.googleusercontent.com/a/abc=s96-c"}');

SELECT 'emails sharing a name both sign up: ' || CASE WHEN count(*) = 3 THEN 'ok' ELSE 'FAIL' END
FROM profiles WHERE id::text LIKE 'aaaaaaaa-0000%' AND username ~ '^player_[0-9a-f]{8}$' AND onboarded_at IS NULL;
SELECT 'only a Google photo is kept: ' || CASE WHEN array_agg(avatar_url ORDER BY id) = ARRAY[NULL, NULL, 'https://lh3.googleusercontent.com/a/abc=s96-c'] THEN 'ok' ELSE 'FAIL' END
FROM profiles WHERE id::text LIKE 'aaaaaaaa-0000%';

SELECT set_config('request.jwt.claims', '{"sub":"aaaaaaaa-0000-0000-0000-000000000001","role":"authenticated"}', true) \g /dev/null
SET LOCAL ROLE authenticated;

SELECT 'setup needs a display name: ' || pg_temp.refused($$UPDATE profiles SET onboarded_at = now() WHERE id = auth.uid()$$, 'display_name_invalid');
UPDATE profiles SET username = 'check_one', display_name = 'Check One', onboarded_at = now() WHERE id = auth.uid();
SELECT 'the placeholder is not kept: ' || CASE WHEN username_changed_at IS NULL THEN 'ok' ELSE 'FAIL' END FROM profiles WHERE id = auth.uid();
SELECT 'bad username: ' || pg_temp.refused($$UPDATE profiles SET username = 'Has Caps' WHERE id = auth.uid()$$, 'username_invalid');
SELECT 'reserved username: ' || pg_temp.refused($$UPDATE profiles SET username = 'admin' WHERE id = auth.uid()$$, 'username_invalid');
SELECT 'pasted avatar: ' || pg_temp.refused($$UPDATE profiles SET avatar_url = 'https://evil.test/x.png' WHERE id = auth.uid()$$, 'profiles_avatar_allowed');
SELECT 'someone else''s upload: ' || pg_temp.refused($$UPDATE profiles SET avatar_url = 'avatars/aaaaaaaa-0000-0000-0000-000000000002/aaaaaaaa-0000-0000-0000-000000000002.jpg' WHERE id = auth.uid()$$, 'profiles_avatar_allowed');
SELECT 'cooldown column is locked: ' || pg_temp.refused($$UPDATE profiles SET username_changed_at = NULL WHERE id = auth.uid()$$, 'permission denied');
SELECT 'old names cannot be listed: ' || pg_temp.refused($$SELECT * FROM old_usernames$$, 'permission denied');

UPDATE profiles SET username = 'check_two' WHERE id = auth.uid();
SELECT 'second change waits: ' || pg_temp.refused($$UPDATE profiles SET username = 'check_three' WHERE id = auth.uid()$$, 'username_cooldown');
UPDATE profiles SET onboarded_at = NULL WHERE id = auth.uid();
SELECT 'setup cannot be undone: ' || CASE WHEN onboarded_at IS NOT NULL THEN 'ok' ELSE 'FAIL' END FROM profiles WHERE id = auth.uid();
SELECT 'old link resolves: ' || CASE WHEN current_username_for('check_one') = 'check_two' THEN 'ok' ELSE 'FAIL' END;

SELECT set_config('request.jwt.claims', '{"sub":"aaaaaaaa-0000-0000-0000-000000000002","role":"authenticated"}', true) \g /dev/null
SELECT 'an old name stays taken: ' || CASE WHEN NOT username_available('check_one') THEN 'ok' ELSE 'FAIL' END;
SELECT 'and cannot be saved: ' || pg_temp.refused($$UPDATE profiles SET username = 'check_one' WHERE id = auth.uid()$$, 'username_taken');
UPDATE profiles SET display_name = 'Nope' WHERE id = 'aaaaaaaa-0000-0000-0000-000000000001';
RESET ROLE;
SELECT 'nobody edits another profile: ' || CASE WHEN display_name = 'Check One' THEN 'ok' ELSE 'FAIL' END
FROM profiles WHERE id = 'aaaaaaaa-0000-0000-0000-000000000001';
ROLLBACK;
