-- ============================================
-- Notification types for guest claim requests
-- ============================================
--
-- Opening a guest's invite link no longer claims the guest at once: it asks
-- the pod owner, who approves or declines (038). These types tell the owner
-- about the request and the requester about the answer.
--
-- ADD VALUE gets its own migration: a new enum value can't be used in the
-- same transaction that adds it.

ALTER TYPE notification_type ADD VALUE IF NOT EXISTS 'pod_player_claim_request';
ALTER TYPE notification_type ADD VALUE IF NOT EXISTS 'pod_player_claim_approved';
ALTER TYPE notification_type ADD VALUE IF NOT EXISTS 'pod_player_claim_declined';
