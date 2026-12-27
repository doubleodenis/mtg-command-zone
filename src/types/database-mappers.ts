/**
 * Database Mappers
 *
 * Converts between snake_case database types and camelCase application types.
 * Use these at the data access boundary — components should never receive raw DB types.
 */

import type { Tables, Enums } from './database.types'
import type { Bracket, ColorIdentity } from './common'
import type { Profile, ProfileSummary } from './profile'
import type { Deck, DeckSummary, DeckWithStats, DeckStats } from './deck'
import type { Friendship, FriendshipStatus, Friend, FriendRequest, OutgoingFriendRequest } from './friendship'
import type { Format, FormatSummary, FormatSlug, FormatConfig, WinConditionType } from './format'
import type { Match, MatchParticipant, MatchWithDetails, MatchParticipantWithDetails, ParticipantStatus } from './match'
import type { Collection, CollectionMember, CollectionRole, MatchAddPermission, CollectionSummary, CollectionMemberWithProfile } from './collection'
import type { NotificationType, NotificationEntityType } from './notification'

// ============================================
// Type Aliases for Database Row Types
// ============================================

export type ProfileRow = Tables<'profiles'>
export type FriendRow = Tables<'friends'>
export type DeckRow = Tables<'decks'>
export type FormatRow = Tables<'formats'>
export type MatchRow = Tables<'matches'>
export type MatchParticipantRow = Tables<'match_participants'>
export type CollectionRow = Tables<'collections'>
export type CollectionMemberRow = Tables<'collection_members'>
export type CollectionMatchRow = Tables<'collection_matches'>
export type NotificationRow = Tables<'notifications'>

// ============================================
// Enum Type Aliases
// ============================================

export type DbFriendshipStatus = Enums<'friendship_status'>
export type DbCollectionRole = Enums<'collection_role'>
export type DbMatchAddPermission = Enums<'match_add_permission'>
export type DbApprovalStatus = Enums<'approval_status'>
export type DbWinConditionType = Enums<'win_condition_type'>
export type DbNotificationType = Enums<'notification_type'>
export type DbNotificationEntityType = Enums<'notification_entity_type'>

// ============================================
// Profile Mappers
// ============================================

export function mapProfileRow(row: ProfileRow): Profile {
  return {
    id: row.id,
    username: row.username,
    displayName: row.display_name ?? null,
    avatarUrl: row.avatar_url,
    createdAt: row.created_at ?? new Date().toISOString(),
    onboardedAt: row.onboarded_at,
    usernameChangedAt: row.username_changed_at,
  }
}

export function mapProfileSummary(
  row: Pick<ProfileRow, 'id' | 'username' | 'display_name' | 'avatar_url'>
): ProfileSummary {
  return {
    id: row.id,
    username: row.username,
    displayName: row.display_name ?? null,
    avatarUrl: row.avatar_url,
  }
}

// ============================================
// Deck Mappers
// ============================================

export function mapDeckRow(row: DeckRow): Deck {
  return {
    id: row.id,
    ownerId: row.owner_id,
    commanderName: row.commander_name,
    partnerName: row.partner_name,
    deckName: row.deck_name,
    colorIdentity: row.color_identity as ColorIdentity,
    bracket: row.bracket as Bracket,
    isActive: row.is_active,
    createdAt: row.created_at ?? new Date().toISOString(),
  }
}

export function mapDeckSummary(row: DeckRow): DeckSummary {
  return {
    id: row.id,
    commanderName: row.commander_name,
    partnerName: row.partner_name,
    deckName: row.deck_name,
    colorIdentity: row.color_identity as ColorIdentity,
    bracket: row.bracket as Bracket,
  }
}

export function mapDeckWithStats(row: DeckRow, stats: DeckStats): DeckWithStats {
  return {
    ...mapDeckRow(row),
    stats,
  }
}

// ============================================
// Friendship Mappers
// ============================================

export function mapFriendshipRow(row: FriendRow): Friendship {
  return {
    id: row.id,
    requesterId: row.requester_id,
    addresseeId: row.addressee_id,
    status: row.status as FriendshipStatus,
    createdAt: row.created_at ?? new Date().toISOString(),
  }
}

export function mapFriendRow(row: FriendRow, otherProfile: ProfileRow, _isRequester: boolean): Friend {
  return {
    id: otherProfile.id,
    username: otherProfile.username,
    displayName: otherProfile.display_name ?? null,
    avatarUrl: otherProfile.avatar_url,
    friendshipId: row.id,
    friendsSince: row.created_at ?? new Date().toISOString(),
  }
}

export function mapFriendRequest(row: FriendRow, requesterProfile: ProfileRow): FriendRequest {
  return {
    id: row.id,
    from: mapProfileSummary(requesterProfile),
    createdAt: row.created_at ?? new Date().toISOString(),
  }
}

export function mapOutgoingFriendRequest(row: FriendRow, addresseeProfile: ProfileRow): OutgoingFriendRequest {
  return {
    id: row.id,
    to: mapProfileSummary(addresseeProfile),
    createdAt: row.created_at ?? new Date().toISOString(),
  }
}

// ============================================
// Format Mappers
// ============================================

export function mapFormatRow(row: FormatRow): Format {
  return {
    id: row.id,
    name: row.name,
    slug: row.slug as FormatSlug,
    minPlayers: row.min_players,
    maxPlayers: row.max_players,
    hasTeams: row.has_teams,
    winConditionType: row.win_condition_type as WinConditionType,
    config: row.config as FormatConfig,
    isActive: row.is_active,
  }
}

export function mapFormatSummary(row: FormatRow): FormatSummary {
  return {
    id: row.id,
    name: row.name,
    slug: row.slug as FormatSlug,
    minPlayers: row.min_players,
    maxPlayers: row.max_players,
    hasTeams: row.has_teams,
  }
}

// ============================================
// Match Mappers
// ============================================

export function mapMatchRow(row: MatchRow): Match {
  return {
    id: row.id,
    createdBy: row.created_by,
    formatId: row.format_id,
    playedAt: row.played_at ?? new Date().toISOString(),
    notes: row.notes,
    matchData: row.match_data as Match['matchData'],
    createdAt: row.created_at ?? new Date().toISOString(),
    locksAt: row.locks_at ?? row.played_at ?? new Date().toISOString(),
  }
}

export function mapMatchWithDetails(
  row: MatchRow,
  format: FormatRow,
  creator: ProfileRow
): MatchWithDetails {
  return {
    ...mapMatchRow(row),
    format: mapFormatSummary(format),
    creator: mapProfileSummary(creator),
  }
}

export function mapMatchParticipantRow(row: MatchParticipantRow): MatchParticipant {
  return {
    id: row.id,
    matchId: row.match_id,
    userId: row.user_id,
    placeholderName: row.placeholder_name,
    deckId: row.deck_id,
    team: row.team,
    isWinner: row.is_winner,
    confirmedAt: row.confirmed_at,
    participantStatus: ((row as MatchParticipantRow & { participant_status?: string }).participant_status ?? 'pending') as ParticipantStatus,
    guestCommanderName: row.guest_commander_name ?? null,
    participantData: row.participant_data as MatchParticipant['participantData'],
    createdAt: row.created_at ?? new Date().toISOString(),
  }
}

export function mapMatchParticipantWithDetails(
  row: MatchParticipantRow,
  profile: ProfileRow | null,
  deck: DeckRow | null
): MatchParticipantWithDetails {
  return {
    ...mapMatchParticipantRow(row),
    profile: profile ? mapProfileSummary(profile) : null,
    deck: deck ? mapDeckSummary(deck) : null,
  }
}

// ============================================
// Collection Mappers
// ============================================

/** The personal pod's stored name is "<username>'s games"; the app calls it Personal everywhere */
export const PERSONAL_POD_NAME = 'Personal'

export function mapCollectionRow(row: CollectionRow): Collection {
  return {
    id: row.id,
    ownerId: row.owner_id,
    name: row.is_personal ? PERSONAL_POD_NAME : row.name,
    description: row.is_personal ? null : row.description,
    isPublic: row.is_public,
    matchAddPermission: row.match_add_permission as MatchAddPermission,
    requireConfirmation: row.require_confirmation,
    isPersonal: row.is_personal,
    createdAt: row.created_at ?? new Date().toISOString(),
  }
}

export function mapCollectionSummary(
  row: CollectionRow,
  memberCount: number,
  matchCount: number
): CollectionSummary {
  return {
    id: row.id,
    name: row.is_personal ? PERSONAL_POD_NAME : row.name,
    description: row.is_personal ? null : row.description,
    isPublic: row.is_public,
    memberCount,
    matchCount,
  }
}

export function mapCollectionMemberRow(row: CollectionMemberRow): CollectionMember {
  return {
    id: row.id,
    collectionId: row.collection_id,
    userId: row.user_id,
    role: row.role as CollectionRole,
    joinedAt: row.joined_at ?? new Date().toISOString(),
  }
}

export function mapCollectionMemberWithProfile(
  row: CollectionMemberRow,
  profile: ProfileRow
): CollectionMemberWithProfile {
  return {
    ...mapCollectionMemberRow(row),
    profile: mapProfileSummary(profile),
  }
}

// ============================================
// Notification Mapper
// ============================================

export function mapNotificationRow(row: NotificationRow) {
  return {
    id: row.id,
    recipientId: row.recipient_id,
    actorId: row.actor_id,
    type: row.type as NotificationType,
    entityType: row.entity_type as NotificationEntityType,
    entityId: row.entity_id,
    data: row.data as Record<string, unknown>,
    readAt: row.read_at,
    seenAt: row.seen_at,
    dismissedAt: row.dismissed_at,
    expiresAt: row.expires_at,
    createdAt: row.created_at ?? new Date().toISOString(),
  }
}
