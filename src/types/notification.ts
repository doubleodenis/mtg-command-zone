/**
 * Notification types
 */

import type { ISODateString, UUID } from './common'
import type { ProfileSummary } from './profile'

/**
 * Notification type enum
 */
export type NotificationType =
  | 'match_pending_confirmation'
  | 'match_pending_approval'
  | 'match_logged'
  | 'collection_invite'
  | 'collection_join_request'
  | 'friend_request'
  | 'friend_accepted'
  | 'pod_player_claim_request'
  | 'pod_player_claim_approved'
  | 'pod_player_claim_declined'

/**
 * Entity types that notifications can reference
 */
export type NotificationEntityType = 'match' | 'collection' | 'player' | 'deck'

/**
 * Base notification record (maps to notifications table)
 */
export type Notification = {
  id: UUID
  recipientId: UUID
  actorId: UUID | null
  type: NotificationType
  entityType: NotificationEntityType
  entityId: UUID
  data: NotificationData
  readAt: ISODateString | null
  seenAt: ISODateString | null
  dismissedAt: ISODateString | null
  expiresAt: ISODateString | null
  createdAt: ISODateString
}

/**
 * Notification with actor profile for display
 */
export type NotificationWithActor = Notification & {
  actor: ProfileSummary | null
}

// ============================================
// Notification Data Payloads (stored in jsonb)
// ============================================

/**
 * Union of all notification data payloads
 */
export type NotificationData =
  | MatchPendingConfirmationData
  | MatchPendingApprovalData
  | MatchLoggedData
  | FriendRequestData
  | FriendAcceptedData
  | CollectionInviteData
  | CollectionJoinRequestData
  | GenericNotificationData

/**
 * Match pending confirmation notification data
 */
export type MatchPendingConfirmationData = {
  match_id: UUID
  participant_id: UUID
  format_name: string
  format_slug: string
  played_at: ISODateString
  creator_username: string
  creator_avatar_url: string | null
  deck_name: string | null
  is_winner: boolean
}

/**
 * Match waiting for the pod owner's approval (sent to the pod owner when
 * someone else adds a match to their pod)
 */
export type MatchPendingApprovalData = {
  match_id: UUID
  collection_id: UUID
  collection_name: string
  format_name: string
  played_at: ISODateString
  adder_username: string
  adder_avatar_url: string | null
}

/**
 * A game was logged with you (sent when your seat counts at once, in pods
 * that don't ask for confirmation). See migration 036.
 */
export type MatchLoggedData = {
  match_id: UUID
  pod_id: UUID | null
  /** Null for a personal pod */
  pod_name: string | null
  format_name: string
  format_slug: string
  played_at: ISODateString
  is_winner: boolean
  /** Your commander in the game, if you picked a deck */
  commander_name: string | null
  winner_names: string[]
}

/**
 * Friend request notification data
 */
export type FriendRequestData = {
  friendship_id: UUID
  requester_id: UUID
  requester_username: string
  requester_avatar_url: string | null
}

/**
 * Friend accepted notification data
 */
export type FriendAcceptedData = {
  friendship_id: UUID
  addressee_id: UUID
  addressee_username: string
  addressee_avatar_url: string | null
}

/**
 * Collection invite notification data
 */
export type CollectionInviteData = {
  collection_id: UUID
  collection_name: string
  owner_id: UUID
  owner_username: string
  owner_avatar_url: string | null
  role: 'owner' | 'member'
}

/**
 * Collection join request notification data (for collection owner)
 */
export type CollectionJoinRequestData = {
  collection_id: UUID
  collection_name: string
  requester_id: UUID
  requester_username: string
  requester_avatar_url: string | null
}

/**
 * Generic notification data fallback
 */
export type GenericNotificationData = Record<string, unknown>

// ============================================
// Notification Display Helpers
// ============================================

/**
 * Get human-readable title for notification type
 */
export function getNotificationTitle(type: NotificationType): string {
  const titles: Record<NotificationType, string> = {
    match_pending_confirmation: 'Confirm a game',
    match_pending_approval: 'Game waiting for your approval',
    match_logged: 'Game logged with you',
    collection_invite: 'Added to a pod',
    collection_join_request: 'Request to join your pod',
    friend_request: 'Friend request',
    friend_accepted: 'Friend request accepted',
    pod_player_claim_request: 'Someone says they are a guest in your pod',
    pod_player_claim_approved: 'Guest claim approved',
    pod_player_claim_declined: 'Guest claim declined',
  }
  return titles[type]
}

/**
 * Collection name carried by collection notifications, if present.
 * The DB trigger (notify_collection_invite) stores it in data.collection_name.
 */
export function getCollectionName(data: NotificationData): string | null {
  return 'collection_name' in data && typeof data.collection_name === 'string'
    ? data.collection_name
    : null
}

/** Guest name carried by guest claim notifications (data.guest_name) */
export function getGuestName(data: NotificationData): string | null {
  return 'guest_name' in data && typeof data.guest_name === 'string' ? data.guest_name : null
}

/**
 * Get URL path for notification click-through
 */
export function getNotificationUrl(notification: Notification): string {
  const { type, entityType, entityId, data } = notification

  // Guest claim requests are answered on the pod's members page.
  if (type === 'pod_player_claim_request') {
    return `/collections/${entityId}/members`
  }

  // Approvals happen on the pod's page, not the match page.
  if (type === 'match_pending_approval' && 'collection_id' in data && typeof data.collection_id === 'string') {
    return `/collections/${data.collection_id}`
  }

  switch (entityType) {
    case 'match':
      return `/match/${entityId}`
    case 'collection':
      return `/collections/${entityId}`
    case 'player':
      // For friend requests/accepts, link to the actor's profile
      if ('requester_username' in data) {
        return `/player/${(data as FriendRequestData).requester_username}`
      }
      if ('addressee_username' in data) {
        return `/player/${(data as FriendAcceptedData).addressee_username}`
      }
      return `/player/${entityId}`
    case 'deck':
      return `/decks/${entityId}`
    default:
      return '/'
  }
}

/**
 * TTL values for notification types (in days)
 */
export const NOTIFICATION_TTL: Record<NotificationType, number | null> = {
  match_pending_confirmation: 7,
  match_pending_approval: 30,
  match_logged: 30,
  collection_invite: 14,
  collection_join_request: 30,
  friend_request: 30,
  friend_accepted: 90,
  pod_player_claim_request: 30,
  pod_player_claim_approved: 30,
  pod_player_claim_declined: 30,
}
