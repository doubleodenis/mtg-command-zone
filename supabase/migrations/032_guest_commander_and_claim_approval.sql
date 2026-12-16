-- 032: Save guest commanders, and make every guest-slot claim go through
-- the match logger's approval.
--
-- 1. Guest commanders
--    The log form lets the logger pick a commander for a guest (placeholder)
--    player, but there was nowhere to store it, so it was dropped on save.
--    It now lives on the participant row. A later change moves guests onto
--    pod players; until then this column is the record.
--
-- 2. Claim approval
--    Migration 028 let a non-logger change a slot's user_id from NULL to
--    themselves, for the match page's instant "Claim This Slot" button.
--    Together with the 001 policy "Participant can confirm own slot" (USING
--    only, so it also acts as the WITH CHECK on the new row), any signed-in
--    user could write themselves into any guest slot as approved, skipping
--    the logger. Claims now work one way only: the claimant may move a slot
--    from no claim to a pending claim in their own name, and only the match
--    logger can attach the account (approveSlotClaim) or reject it.

-- ------------------------------------------------------------------
-- 1. Guest commander column
-- ------------------------------------------------------------------
ALTER TABLE match_participants
  ADD COLUMN IF NOT EXISTS guest_commander_name text;

ALTER TABLE match_participants
  DROP CONSTRAINT IF EXISTS match_participants_guest_commander_name_length;
ALTER TABLE match_participants
  ADD CONSTRAINT match_participants_guest_commander_name_length
  CHECK (guest_commander_name IS NULL OR char_length(guest_commander_name) <= 200);

COMMENT ON COLUMN match_participants.guest_commander_name IS
  'Commander the logger picked for a guest (placeholder) player. Kept after a claim so the claimant can turn it into a deck.';

-- ------------------------------------------------------------------
-- 2. Lock down what a non-logger may change on a participant row
-- ------------------------------------------------------------------
CREATE OR REPLACE FUNCTION enforce_participant_self_update_columns()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $function$
BEGIN
  -- service_role / triggers / pg_cron
  IF auth.uid() IS NULL THEN
    RETURN NEW;
  END IF;

  -- The match logger owns the result, approves claims and may edit the row.
  IF EXISTS (
    SELECT 1 FROM matches
    WHERE id = NEW.match_id AND created_by = auth.uid()
  ) THEN
    RETURN NEW;
  END IF;

  -- Only the logger attaches an account to a slot (by approving a claim).
  IF NEW.user_id IS DISTINCT FROM OLD.user_id THEN
    RAISE EXCEPTION 'not authorized: only the match logger can assign a participant slot';
  END IF;

  -- A claim may only be requested, in the claimant's own name, on a slot
  -- that has no claim yet. Approving or rejecting is the logger's.
  IF NEW.claim_status IS DISTINCT FROM OLD.claim_status
     OR NEW.claimed_by IS DISTINCT FROM OLD.claimed_by THEN
    IF NOT (
      OLD.user_id IS NULL
      AND OLD.claim_status = 'none'
      AND OLD.claimed_by IS NULL
      AND NEW.claim_status = 'pending'
      AND NEW.claimed_by = auth.uid()
    ) THEN
      RAISE EXCEPTION 'not authorized: a claim can only be requested, and only the match logger can approve it';
    END IF;
  END IF;

  IF NEW.placeholder_name     IS DISTINCT FROM OLD.placeholder_name
     OR NEW.guest_commander_name IS DISTINCT FROM OLD.guest_commander_name THEN
    RAISE EXCEPTION 'not authorized: only the match logger can change a guest player';
  END IF;

  IF NEW.is_winner IS DISTINCT FROM OLD.is_winner
     OR NEW.team     IS DISTINCT FROM OLD.team
     OR NEW.match_id IS DISTINCT FROM OLD.match_id THEN
    RAISE EXCEPTION 'not authorized: only the match creator can change the match result';
  END IF;

  RETURN NEW;
END;
$function$;

-- The trigger itself is unchanged (028); CREATE OR REPLACE keeps it bound.
REVOKE ALL ON FUNCTION enforce_participant_self_update_columns() FROM PUBLIC, anon, authenticated;

-- Give the own-slot policy an explicit write check. It matches the old
-- implicit one; the trigger above is what stops a slot changing hands.
DROP POLICY IF EXISTS "Participant can confirm own slot" ON match_participants;
CREATE POLICY "Participant can confirm own slot"
  ON match_participants FOR UPDATE
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);
