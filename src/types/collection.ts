/**
 * Collection types - named groups of matches
 */

import type { ISODateString, UUID } from './common'
import type { ProfileSummary } from './profile'

/**
 * Permission level for adding matches to a collection
 */
export type MatchAddPermission = 'owner_only' | 'any_member' | 'any_member_approval_required'

/**
 * Role within a collection
 */
export type CollectionRole = 'owner' | 'member'

/**
 * Approval status for matches in collections requiring approval
 */
export type ApprovalStatus = 'approved' | 'pending' | 'rejected'

/**
 * Collection record (maps to collections table)
 */
export type Collection = {
  id: UUID
  ownerId: UUID
  name: string
  description: string | null
  isPublic: boolean
  matchAddPermission: MatchAddPermission
  /**
   * When true, players other than the logger confirm their own seat before
   * it counts. Off by default: a match counts as soon as it is logged.
   */
  requireConfirmation: boolean
  /** A user's own pod for matches that belong to no shared pod */
  isPersonal: boolean
  createdAt: ISODateString
}

/**
 * Collection with owner profile
 */
export type CollectionWithOwner = Collection & {
  owner: ProfileSummary
}

/**
 * Collection summary for lists and cards
 */
export type CollectionSummary = Pick<Collection, 'id' | 'name' | 'description' | 'isPublic'> & {
  memberCount: number
  matchCount: number
}

/**
 * Collection member record (maps to collection_members table)
 */
export type CollectionMember = {
  id: UUID
  collectionId: UUID
  userId: UUID
  role: CollectionRole
  joinedAt: ISODateString
}

/**
 * Collection member with profile data
 */
export type CollectionMemberWithProfile = CollectionMember & {
  profile: ProfileSummary
}

/**
 * Full collection details with members
 */
export type CollectionWithMembers = CollectionWithOwner & {
  members: CollectionMemberWithProfile[]
}

/**
 * Collection with user's membership status
 */
export type CollectionWithMembership = Collection & {
  isMember: boolean
  userRole: CollectionRole | null
  memberCount: number
  matchCount: number
}

/**
 * Collection match join record (maps to collection_matches table)
 */
export type CollectionMatch = {
  id: UUID
  collectionId: UUID
  matchId: UUID
  addedBy: UUID
  approvalStatus: ApprovalStatus
  addedAt: ISODateString
}

/**
 * Payload for creating a new collection
 */
export type CreateCollectionPayload = {
  name: string
  description?: string | null
  isPublic?: boolean
  matchAddPermission?: MatchAddPermission
  requireConfirmation?: boolean
}

/**
 * Payload for updating a collection
 */
export type UpdateCollectionPayload = {
  name?: string
  description?: string | null
  isPublic?: boolean
  matchAddPermission?: MatchAddPermission
  requireConfirmation?: boolean
}

/**
 * Payload for inviting a member to a collection
 */
export type InviteCollectionMemberPayload = {
  userId: UUID
}

/**
 * Payload for adding a match to a collection
 */
export type AddMatchToCollectionPayload = {
  matchId: UUID
}

/**
 * Payload for responding to a match approval request
 */
export type MatchApprovalResponsePayload = {
  approvalStatus: 'approved' | 'rejected'
}

/**
 * Pending match approval with match and submitter details
 */
export type PendingMatchApproval = {
  collectionMatchId: UUID
  matchId: UUID
  addedBy: ProfileSummary
  addedAt: ISODateString
  matchSummary: {
    formatName: string
    formatSlug: string
    playedAt: ISODateString
    participantCount: number
    winnerNames: string[]
  }
}

/**
 * User's activity within a collection
 */
export type CollectionActivity = {
  collection: CollectionSummary
  userStats: {
    gamesPlayed: number
    wins: number
    winRate: number
    rating: number
    ratingDelta: number
    /** Place on the pod's overall leaderboard; null before their first rated game */
    rank: number | null
    /** Players on the pod's leaderboard */
    rankedCount: number
    /** When the pod's last game was played */
    lastPlayedAt: ISODateString | null
    /** Matches in this collection where the user is a participant but hasn't confirmed yet */
    unconfirmedMatchCount: number
    /** Matches the user submitted to this collection that are awaiting owner approval */
    pendingApprovalCount: number
  }
  topPlayer?: {
    profile: ProfileSummary
    winRate: number
    gamesPlayed: number
  }
}

// ============================================
// Pod players
// ============================================

/**
 * Someone who plays in a pod (maps to pod_players). Registered members have
 * a userId and profile; guests have neither until they claim their invite.
 */
export type PodPlayer = {
  id: UUID
  collectionId: UUID
  displayName: string
  userId: UUID | null
  defaultCommanderName: string | null
  claimedAt: ISODateString | null
  profile: ProfileSummary | null
}

/**
 * What an invite link shows before the guest claims it
 */
export type PodPlayerInvite = {
  podPlayerId: UUID
  displayName: string
  collectionId: UUID
  collectionName: string
  matchCount: number
  commanderNames: string[]
  isClaimed: boolean
  alreadyInPod: boolean
  /** The viewer owns the pod, so their claim needs no approval */
  isPodOwner: boolean
  /** The viewer's latest claim request for this guest, if any */
  requestStatus: PodPlayerClaimStatus | null
}

export type PodPlayerClaimStatus = 'pending' | 'approved' | 'declined'

/**
 * What a pod's invite link shows: the pod, whether the viewer is in it, and
 * its unclaimed guests the viewer can ask to be
 */
export type PodInvite = {
  collectionId: UUID
  collectionName: string
  ownerUsername: string | null
  memberCount: number
  isMember: boolean
  /** The viewer owns the pod, so their claim needs no approval */
  isOwner: boolean
  guests: PodInviteGuest[]
}

export type PodInviteGuest = {
  podPlayerId: UUID
  displayName: string
  matchCount: number
  commanderNames: string[]
  /** The viewer's latest claim request for this guest, if any */
  requestStatus: PodPlayerClaimStatus | null
}

/**
 * Someone asking to be a guest pod player, waiting on the pod owner
 * (maps to pod_player_claim_requests)
 */
export type PodPlayerClaimRequest = {
  id: UUID
  podPlayerId: UUID
  guestName: string
  requester: {
    id: UUID
    username: string
    displayName: string | null
    avatarUrl: string | null
  }
  createdAt: string
}
