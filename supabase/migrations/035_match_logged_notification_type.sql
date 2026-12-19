-- ============================================
-- New notification type: a game was logged with you
-- ============================================
--
-- Confirmation is off by default (migration 034), so a player whose seat
-- counts at once never hears that a game was logged with them, and their
-- pod rating moves without them knowing. This type tells them.
--
-- ADD VALUE gets its own migration: a new enum value can't be used in the
-- same transaction that adds it. 036 creates the trigger that sends it.

ALTER TYPE notification_type ADD VALUE IF NOT EXISTS 'match_logged';
