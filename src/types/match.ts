/**
 * Match and participant types
 */

import type { ISODateString, UUID } from './common'
import type { DeckSummary } from './deck'
import type { FormatSlug, FormatSummary, MatchData, ParticipantData } from './format'
import type { ProfileSummary } from './profile'
import type { RatingDelta } from './rating'

/**
 * Claim status for placeholder participants
 */
export type ClaimStatus = 'none' | 'pending' | 'approved' | 'rejected'

/**
 * Participant confirmation status.
 *
 * 'auto_confirmed' is a legacy value from the pre-friendship-gated design
 * (it was set when a universal 24h lock window expired without the
 * participant confirming). Current code never writes it -- the
 * friendship-gated model either confirms a participant immediately (as
 * 'confirmed', via an accepted friendship with the reporter) or leaves them
 * 'pending' indefinitely until they confirm or become friends with the
 * reporter. Kept in the enum for historical data compatibility with rows
 * written before this branch.
 */
export type ParticipantStatus = 'pending' | 'confirmed' | 'auto_confirmed'

/**
 * Match record (maps to matches table)
 */
export type Match = {
  id: UUID
  createdBy: UUID
  formatId: UUID
  playedAt: ISODateString
  notes: string | null
  matchData: MatchData
  createdAt: ISODateString
  /** When the match becomes locked and ratings are applied */
  locksAt: ISODateString
  /** Whether the match needs rating recalculation due to post-lock edits */
  isDirty: boolean
  /** When the nightly recalc job last processed this match */
  lastRecalculatedAt: ISODateString | null
  /** When ratings were applied to the ratings table (null = still in lock window) */
  ratingsAppliedAt: ISODateString | null
}

/**
 * Match with format and creator info
 */
export type MatchWithDetails = Match & {
  format: FormatSummary
  creator: ProfileSummary
}

/**
 * Match participant record (maps to match_participants table)
 */
export type MatchParticipant = {
  id: UUID
  matchId: UUID
  userId: UUID | null // null for placeholder
  placeholderName: string | null // used when userId is null
  deckId: UUID | null
  team: string | null
  isWinner: boolean
  confirmedAt: ISODateString | null // null = unconfirmed
  /** Confirmation status: pending, confirmed (manual/friend-auto), or auto_confirmed (legacy, see ParticipantStatus) */
  participantStatus: ParticipantStatus
  claimedBy: UUID | null
  claimStatus: ClaimStatus
  /** Commander picked for a guest slot; null for registered players' slots logged with a deck */
  guestCommanderName: string | null
  participantData: ParticipantData
  createdAt: ISODateString
}

/**
 * Match participant with related data
 */
export type MatchParticipantWithDetails = MatchParticipant & {
  profile: ProfileSummary | null // null for placeholder
  deck: DeckSummary | null
  claimant: ProfileSummary | null // user who claimed this slot
}

/**
 * Display info for any participant (registered or placeholder)
 */
export type ParticipantDisplayInfo = {
  id: UUID
  userId: UUID | null // null for placeholder participants
  name: string
  /** Profile username for linking to /player/[username]; null for placeholders */
  username: string | null
  avatarUrl: string | null
  isRegistered: boolean
  isConfirmed: boolean
  /** Confirmation status: pending, confirmed, or auto_confirmed (legacy, see ParticipantStatus) */
  participantStatus: ParticipantStatus
  deck: DeckSummary | null
  /** Commander picked for a guest slot (no deck); null otherwise */
  guestCommanderName: string | null
  team: string | null
  isWinner: boolean
  ratingDelta: RatingDelta | null // null if not confirmed
  participantData: ParticipantData | null // format-specific metadata
  claimStatus: ClaimStatus // 'none' | 'pending' | 'approved' | 'rejected'
}

/**
 * Full match details with all participants
 */
export type MatchWithParticipants = MatchWithDetails & {
  participants: MatchParticipantWithDetails[]
}

/**
 * Match summary for lists and cards
 */
export type MatchSummary = {
  id: UUID
  formatName: string
  formatSlug: FormatSlug
  playedAt: ISODateString
  participantCount: number
  confirmedCount: number
  winnerNames: string[]
  isFullyConfirmed: boolean
  /** When the match becomes locked */
  locksAt: ISODateString
  /** Whether the lock window has expired */
  isLocked: boolean
  /** Whether ratings have been applied to the ratings table */
  ratingsApplied: boolean
}

/**
 * Match card display data
 */
export type MatchCardData = MatchSummary & {
  participants: ParticipantDisplayInfo[]
  userParticipant: ParticipantDisplayInfo | null // current user's slot if participating
  /** Whether the match needs rating recalculation due to post-lock edits */
  isDirty: boolean
  /** When ratings were applied (null = not yet applied) */
  ratingsAppliedAt: ISODateString | null
}

// ============================================
// Match Creation Types
// ============================================

/**
 * Participant input during match creation (registered user)
 */
export type RegisteredParticipantInput = {
  type: 'registered'
  userId: UUID
  deckId: UUID | null
  team?: string | null
}

/**
 * Participant input during match creation (placeholder/guest)
 */
export type PlaceholderParticipantInput = {
  type: 'placeholder'
  placeholderName: string
  /** Commander the logger picked for the guest (card name), if any */
  commanderName?: string | null
  team?: string | null
}

/**
 * Union type for participant inputs
 */
export type ParticipantInput = RegisteredParticipantInput | PlaceholderParticipantInput

/**
 * Payload for creating a new match
 */
export type CreateMatchPayload = {
  formatId: UUID
  /** The pod the match is logged in */
  podId: UUID
  playedAt?: ISODateString
  notes?: string | null
  matchData: MatchData
  participants: ParticipantInput[]
  winnerIndices: number[] // Indices in participants array who won
}

/**
 * Payload for confirming a match
 */
export type ConfirmMatchPayload = {
  matchId: UUID
  participantId: UUID
}

/**
 * Payload for updating a participant's deck (retroactive update)
 */
export type UpdateParticipantDeckPayload = {
  participantId: UUID
  deckId: UUID
}

// ============================================
// Match Filter/Query Types
// ============================================

/**
 * Filters for match queries
 */
export type MatchFilters = {
  formatId?: UUID
  userId?: UUID // matches involving this user
  collectionId?: UUID
  startDate?: ISODateString
  endDate?: ISODateString
  isFullyConfirmed?: boolean
  createdBy?: UUID
}

/**
 * Sort options for match queries
 */
export type MatchSortField = 'playedAt' | 'createdAt'

// ============================================
// Notification Types
// ============================================

/**
 * Pending confirmation for a user
 */
export type PendingConfirmation = {
  matchId: UUID
  participantId: UUID
  match: MatchSummary
  createdAt: ISODateString
  /** Whether this participant already has a deck assigned */
  hasDeckAssigned: boolean
}

