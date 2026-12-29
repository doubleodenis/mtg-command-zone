-- 043: the five Commander brackets Wizards announced on December 14, 2026.
-- https://magic.wizards.com/en/news/announcements/commander-brackets-beta-update-december-14-2026
--
--   1 Exhibition, 2 Battlecruiser, 3 Clash, 4 High-Power (new), 5 Unlimited
--
-- The app had four, and its 4 was cEDH. cEDH now sits in 5, so every deck at
-- 4 moves to 5. Decks at 1-3 keep their number; owners can move one that
-- fits another bracket better, High-Power included.
--
-- Seats already logged keep the number they were rated with, so no past
-- rating moves (see 039). A seat logged as cEDH before this stays at 4.

ALTER TABLE decks DROP CONSTRAINT IF EXISTS decks_bracket_check;
ALTER TABLE decks
  ADD CONSTRAINT decks_bracket_check CHECK (bracket BETWEEN 1 AND 5);

ALTER TABLE match_participants DROP CONSTRAINT IF EXISTS match_participants_bracket_range;
ALTER TABLE match_participants
  ADD CONSTRAINT match_participants_bracket_range CHECK (bracket BETWEEN 1 AND 5);

COMMENT ON COLUMN match_participants.bracket IS
  'The bracket this seat was logged with (1-5; 1-4 before migration 043, where 4 was cEDH). Ratings use it; it does not follow later deck changes.';

UPDATE decks SET bracket = 5 WHERE bracket = 4;
