-- ============================================
-- Profile setup, username rules and avatars
-- ============================================
--
-- 1. Sign-up no longer builds the username from the email address. That
--    leaked part of the email on public profiles, and failed the whole
--    sign-up when two addresses shared the part before the @. New accounts
--    get a neutral player_xxxxxxxx name and pick their own at /welcome.
-- 2. profiles.onboarded_at records that the player has picked a display name
--    and username. The app sends anyone without it to /welcome.
-- 3. The database now checks usernames, display names and avatars, not just
--    the settings form. A username can change once every 30 days, and the old
--    one stays reserved so links to it can redirect.
-- 4. An avatar is an uploaded photo in the avatars bucket, a commander's art,
--    or the player's Discord or Google photo. Other addresses are refused.

ALTER TABLE profiles
  ADD COLUMN IF NOT EXISTS onboarded_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS username_changed_at TIMESTAMPTZ;

COMMENT ON COLUMN profiles.onboarded_at IS 'When the player finished /welcome. NULL sends them there.';
COMMENT ON COLUMN profiles.username_changed_at IS 'Last username change after setup. Set by trigger; the next change waits 30 days.';
COMMENT ON COLUMN profiles.display_name IS 'The name shown across the app, picked at /welcome. Can contain spaces; not unique.';
COMMENT ON COLUMN profiles.avatar_url IS 'avatars/<user id>/<file>.jpg (uploaded), commander:<card name>, or a Discord/Google photo URL. See src/lib/avatar.ts.';

-- ============================================
-- Existing accounts
-- ============================================

-- Accounts that never got a profile row.
INSERT INTO profiles (id, username)
SELECT u.id, 'player_' || substr(md5(u.id::text), 1, 8)
FROM auth.users u
LEFT JOIN profiles p ON p.id = u.id
WHERE p.id IS NULL
ON CONFLICT DO NOTHING;

-- The display name typed on the sign-up form was never saved; bring it back.
-- Names from Google or Discord are left alone: nobody chose to publish those.
UPDATE profiles p
SET display_name = left(btrim(u.raw_user_meta_data->>'display_name'), 30)
FROM auth.users u
WHERE u.id = p.id
  AND p.display_name IS NULL
  AND btrim(COALESCE(u.raw_user_meta_data->>'display_name', '')) <> '';

-- Anyone with a display name is set up. The rest see /welcome once.
UPDATE profiles SET onboarded_at = NOW()
WHERE onboarded_at IS NULL AND btrim(COALESCE(display_name, '')) <> '';

-- ============================================
-- Avatars
-- ============================================

CREATE OR REPLACE FUNCTION is_allowed_avatar(p_user_id UUID, p_avatar TEXT)
RETURNS BOOLEAN
LANGUAGE sql
IMMUTABLE
SET search_path = public, pg_temp
AS $$
  SELECT p_avatar IS NULL
    OR p_avatar ~ ('^avatars/' || p_user_id::text || '/[0-9a-f-]{36}\.jpg$')
    OR p_avatar ~ '^commander:[^[:cntrl:]]{1,150}$'
    OR p_avatar ~ '^https://cdn\.discordapp\.com/(avatars|embed/avatars|guilds)/[A-Za-z0-9_./?=&-]+$'
    OR p_avatar ~ '^https://lh3\.googleusercontent\.com/a/[A-Za-z0-9_=.-]+$'
    OR p_avatar ~ '^https://lh3\.googleusercontent\.com/a-/[A-Za-z0-9_=.-]+$'
$$;

-- Pasted image addresses stop working; those players fall back to initials.
UPDATE profiles SET avatar_url = NULL WHERE NOT is_allowed_avatar(id, avatar_url);

ALTER TABLE profiles DROP CONSTRAINT IF EXISTS profiles_avatar_allowed;
ALTER TABLE profiles ADD CONSTRAINT profiles_avatar_allowed CHECK (is_allowed_avatar(id, avatar_url));

INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES ('avatars', 'avatars', true, 524288, ARRAY['image/jpeg'])
ON CONFLICT (id) DO UPDATE
SET public = EXCLUDED.public,
    file_size_limit = EXCLUDED.file_size_limit,
    allowed_mime_types = EXCLUDED.allowed_mime_types;

-- Reading goes through the public bucket URL. Players can list, add and
-- remove files only in the folder named after their own id.
DROP POLICY IF EXISTS "Players see their own avatar files" ON storage.objects;
CREATE POLICY "Players see their own avatar files"
  ON storage.objects FOR SELECT TO authenticated
  USING (bucket_id = 'avatars' AND (storage.foldername(name))[1] = (SELECT auth.uid())::text);

-- A policy can't query its own table, so the upload policy counts through this.
CREATE OR REPLACE FUNCTION own_avatar_file_count()
RETURNS BIGINT
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT count(*) FROM storage.objects
  WHERE bucket_id = 'avatars' AND (storage.foldername(name))[1] = auth.uid()::text
$$;
REVOKE ALL ON FUNCTION own_avatar_file_count() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION own_avatar_file_count() TO authenticated;

DROP POLICY IF EXISTS "Players upload their own avatar" ON storage.objects;
CREATE POLICY "Players upload their own avatar"
  ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (
    bucket_id = 'avatars'
    AND (storage.foldername(name))[1] = (SELECT auth.uid())::text
    -- The app clears unused files as it goes; this stops anyone filling the bucket.
    AND own_avatar_file_count() < 5
  );

DROP POLICY IF EXISTS "Players remove their own avatar files" ON storage.objects;
CREATE POLICY "Players remove their own avatar files"
  ON storage.objects FOR DELETE TO authenticated
  USING (bucket_id = 'avatars' AND (storage.foldername(name))[1] = (SELECT auth.uid())::text);

-- ============================================
-- Usernames
-- ============================================

CREATE TABLE IF NOT EXISTS old_usernames (
  username TEXT PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  released_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_old_usernames_user ON old_usernames(user_id);

-- Only the functions below read it, so nobody can list a player's old names.
ALTER TABLE old_usernames ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON old_usernames FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION is_valid_username(p_username TEXT)
RETURNS BOOLEAN
LANGUAGE sql
IMMUTABLE
SET search_path = public, pg_temp
AS $$
  SELECT p_username ~ '^[a-z0-9_]{3,20}$'
    AND p_username <> ALL (ARRAY[
      'admin', 'administrator', 'commandzone', 'command_zone',
      'moderator', 'official', 'support', 'system'
    ])
$$;

-- Can the caller take this username? True for their own current or old one.
CREATE OR REPLACE FUNCTION username_available(p_username TEXT)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT is_valid_username(p_username)
    AND NOT EXISTS (
      SELECT 1 FROM profiles WHERE username = p_username AND id <> auth.uid()
    )
    AND NOT EXISTS (
      SELECT 1 FROM old_usernames WHERE username = p_username AND user_id <> auth.uid()
    )
$$;

-- The current username behind an old one, for redirecting old profile links.
CREATE OR REPLACE FUNCTION current_username_for(p_old_username TEXT)
RETURNS TEXT
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT p.username
  FROM old_usernames o
  JOIN profiles p ON p.id = o.user_id
  WHERE o.username = lower(p_old_username)
$$;

-- Checks run only on what changed, so an older profile with a username that
-- breaks today's rules can still save everything else.
CREATE OR REPLACE FUNCTION check_profile_change()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
  IF TG_OP = 'INSERT' OR NEW.username IS DISTINCT FROM OLD.username THEN
    IF NOT is_valid_username(NEW.username) THEN
      RAISE EXCEPTION 'username_invalid' USING ERRCODE = 'check_violation';
    END IF;
    IF EXISTS (
      SELECT 1 FROM old_usernames WHERE username = NEW.username AND user_id <> NEW.id
    ) THEN
      RAISE EXCEPTION 'username_taken' USING ERRCODE = 'unique_violation';
    END IF;
  END IF;

  IF NEW.display_name IS NOT NULL
     AND (TG_OP = 'INSERT' OR NEW.display_name IS DISTINCT FROM OLD.display_name)
     AND (NEW.display_name <> btrim(NEW.display_name)
          OR char_length(NEW.display_name) NOT BETWEEN 1 AND 30
          OR NEW.display_name ~ '[[:cntrl:]]') THEN
    RAISE EXCEPTION 'display_name_invalid' USING ERRCODE = 'check_violation';
  END IF;

  IF TG_OP = 'UPDATE' THEN
    -- Setup happens once, and leaves the player with a display name.
    IF OLD.onboarded_at IS NOT NULL THEN
      NEW.onboarded_at := OLD.onboarded_at;
    END IF;
    IF NEW.onboarded_at IS NOT NULL AND NEW.display_name IS NULL THEN
      RAISE EXCEPTION 'display_name_invalid' USING ERRCODE = 'check_violation';
    END IF;

    -- Before setup is done the username is only a placeholder: picking one
    -- isn't a change, and the placeholder isn't kept.
    IF NEW.username IS DISTINCT FROM OLD.username AND OLD.onboarded_at IS NOT NULL THEN
      IF OLD.username_changed_at > NOW() - INTERVAL '30 days' THEN
        RAISE EXCEPTION 'username_cooldown' USING ERRCODE = 'check_violation';
      END IF;
      NEW.username_changed_at := NOW();
      DELETE FROM old_usernames WHERE username = NEW.username AND user_id = NEW.id;
      INSERT INTO old_usernames (username, user_id) VALUES (OLD.username, NEW.id)
      ON CONFLICT (username) DO UPDATE SET released_at = NOW();
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS check_profile_change ON profiles;
CREATE TRIGGER check_profile_change
  BEFORE INSERT OR UPDATE ON profiles
  FOR EACH ROW
  EXECUTE FUNCTION check_profile_change();

-- Players write only these columns, and never insert a profile themselves:
-- the sign-up trigger below makes it.
REVOKE INSERT, UPDATE ON profiles FROM PUBLIC, anon, authenticated;
GRANT UPDATE (username, display_name, avatar_url, onboarded_at) ON profiles TO authenticated;

-- ============================================
-- Sign-up
-- ============================================

-- Sign-up metadata can be written by the person signing up, so everything
-- taken from it is checked, and nothing in it can make the sign-up fail.
CREATE OR REPLACE FUNCTION handle_new_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_username TEXT := NEW.raw_user_meta_data->>'username';
  v_avatar TEXT := NEW.raw_user_meta_data->>'avatar_url';
BEGIN
  IF NOT is_allowed_avatar(NEW.id, v_avatar) THEN
    v_avatar := NULL;
  END IF;

  IF v_username IS NULL
     OR NOT is_valid_username(v_username)
     OR EXISTS (SELECT 1 FROM profiles WHERE username = v_username)
     OR EXISTS (SELECT 1 FROM old_usernames WHERE username = v_username) THEN
    v_username := NULL;
  END IF;

  FOR attempt IN 1..5 LOOP
    BEGIN
      INSERT INTO profiles (id, username, avatar_url)
      VALUES (
        NEW.id,
        COALESCE(v_username, 'player_' || substr(md5(gen_random_uuid()::text), 1, 8)),
        v_avatar
      );
      RETURN NEW;
    EXCEPTION WHEN unique_violation THEN
      v_username := NULL;
    END;
  END LOOP;

  RAISE EXCEPTION 'Could not make a profile for %', NEW.id;
END;
$$;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW
  EXECUTE FUNCTION handle_new_user();

-- ============================================
-- Function grants (deny by default, see migration 027)
-- ============================================

REVOKE ALL ON FUNCTION handle_new_user() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION check_profile_change() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION is_valid_username(TEXT) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION is_allowed_avatar(UUID, TEXT) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION username_available(TEXT) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION current_username_for(TEXT) FROM PUBLIC;
-- The avatar check constraint runs as whoever saves the profile.
GRANT EXECUTE ON FUNCTION is_allowed_avatar(UUID, TEXT) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION username_available(TEXT) TO authenticated;
GRANT EXECUTE ON FUNCTION current_username_for(TEXT) TO anon, authenticated;
