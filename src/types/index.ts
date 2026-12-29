/**
 * Central export for all application types
 */

// Common utility types
export type {
  AsyncResult,
  Bracket,
  ColorIdentity,
  ISODateString,
  PaginatedResponse,
  PaginationParams,
  Result,
  SortDirection,
  SortParams,
  UUID,
} from './common'
export {
  BRACKETS,
  BRACKET_DESCRIPTIONS,
  BRACKET_NAMES,
  BRACKET_OPTIONS,
  DEFAULT_BRACKET,
  isBracket,
} from './common'

// Profile types
export type {
  FormatStats,
  LeaderboardEntry,
  PlayerStats,
  Profile,
  ProfileSummary,
  ProfileUpdatePayload,
  ProfileWithStats,
} from './profile'

// Deck types
export type {
  CardPreview,
  CreateDeckPayload,
  Deck,
  DeckStats,
  DeckSummary,
  DeckWithStats,
  ScryfallCard,
  UpdateDeckPayload,
} from './deck'
export { isPlaceholderDeck, PLACEHOLDER_DECK_NAME } from './deck'

// Friendship types
export type {
  Friend,
  Friendship,
  FriendRequest,
  FriendRequestResponsePayload,
  FriendshipStatus,
  FriendshipWithProfiles,
  OutgoingFriendRequest,
  SendFriendRequestPayload,
} from './friendship'

// Format types
export type {
  Format,
  FormatConfig,
  FormatConfig1v1,
  FormatConfig2v2,
  FormatConfig3v3,
  FormatConfig2hd,
  FormatConfigFFA,
  FormatConfigPentagram,
  FormatSlug,
  FormatSummary,
  MatchData,
  MatchDataPentagram,
  MatchDataSimple,
  MatchDataTeam,
  ParticipantData,
  ParticipantDataPentagram,
  ParticipantDataSimple,
  ParticipantDataTeam,
  WinConditionType,
} from './format'
export { getPentagramEnemies, PENTAGRAM_ADJACENCY_MAP } from './format'

// Collection types
export type {
  AddMatchToCollectionPayload,
  ApprovalStatus,
  Collection,
  CollectionActivity,
  CollectionMatch,
  CollectionMember,
  CollectionMemberWithProfile,
  CollectionRole,
  CollectionSummary,
  CollectionWithMembership,
  CollectionWithMembers,
  CollectionWithOwner,
  CreateCollectionPayload,
  InviteCollectionMemberPayload,
  MatchAddPermission,
  MatchApprovalResponsePayload,
  PendingMatchApproval,
  PodPlayer,
  PodPlayerInvite,
  PodInvite,
  PodInviteGuest,
  PodPlayerClaimRequest,
  PodPlayerClaimStatus,
  UpdateCollectionPayload,
} from './collection'

// Match types
export type {
  ConfirmMatchPayload,
  CreateMatchPayload,
  Match,
  MatchCardData,
  MatchFilters,
  MatchParticipant,
  MatchParticipantWithDetails,
  MatchSortField,
  MatchSummary,
  MatchWithDetails,
  MatchWithParticipants,
  ParticipantDisplayInfo,
  ParticipantInput,
  ParticipantStatus,
  PendingConfirmation,
  PlaceholderParticipantInput,
  RegisteredParticipantInput,
  UpdateParticipantDeckPayload,
} from './match'

// Rating types
export type {
  PodFormatRating,
  PodRatingChange,
  PodStanding,
  RatingDelta,
} from './rating'
export { RATING_CONFIG } from './rating'

// Notification types
export type {
  CollectionInviteData,
  CollectionJoinRequestData,
  FriendAcceptedData,
  FriendRequestData,
  GenericNotificationData,
  MatchPendingApprovalData,
  MatchPendingConfirmationData,
  Notification,
  NotificationData,
  NotificationEntityType,
  NotificationType,
  NotificationWithActor,
} from './notification'
export {
  getNotificationTitle,
  getNotificationUrl,
  NOTIFICATION_TTL,
} from './notification'

// Database types (Supabase generated)
export type { Database, Json, Tables, TablesInsert, TablesUpdate, Enums } from './database.types'

// Database mappers (snake_case → camelCase)
export {
  // Row type aliases
  type ProfileRow,
  type FriendRow,
  type DeckRow,
  type FormatRow,
  type MatchRow,
  type MatchParticipantRow,
  type CollectionRow,
  type CollectionMemberRow,
  type CollectionMatchRow,
  type NotificationRow,
  // Mapper functions
  mapProfileRow,
  mapProfileSummary,
  mapDeckRow,
  mapDeckSummary,
  mapDeckWithStats,
  mapFriendshipRow,
  mapFriendRow,
  mapFriendRequest,
  mapFormatRow,
  mapFormatSummary,
  mapMatchRow,
  mapMatchWithDetails,
  mapMatchParticipantRow,
  mapMatchParticipantWithDetails,
  mapCollectionRow,
  mapCollectionSummary,
  mapCollectionMemberRow,
  mapCollectionMemberWithProfile,
  mapNotificationRow,
} from './database-mappers'