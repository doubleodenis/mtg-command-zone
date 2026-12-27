/**
 * Profile types for user accounts
 */

import type { ISODateString, UUID } from './common'

/**
 * User profile data (maps to profiles table)
 */
export type Profile = {
  id: UUID
  username: string
  displayName: string | null
  /** A stored avatar, not always an address: show it with <Avatar> */
  avatarUrl: string | null
  createdAt: ISODateString
  /** When they finished /welcome; null sends them there */
  onboardedAt: ISODateString | null
  /** Last username change after setup; the next one waits 30 days */
  usernameChangedAt: ISODateString | null
}

/**
 * Profile for display in lists, cards, and compact views
 */
export type ProfileSummary = Pick<Profile, 'id' | 'username' | 'displayName' | 'avatarUrl'>

/**
 * Profile with aggregated stats
 */
export type ProfileWithStats = Profile & {
  stats: PlayerStats
}

/**
 * Player statistics (derived from matches)
 */
export type PlayerStats = {
  totalMatches: number
  wins: number
  losses: number
  winRate: number
  currentStreak: number
  longestWinStreak: number
}

/**
 * Player stats scoped to a specific format
 */
export type FormatStats = PlayerStats & {
  formatId: UUID
  formatName: string
}

/**
 * Profile update payload
 */
export type ProfileUpdatePayload = {
  username?: string
  displayName?: string | null
  avatarUrl?: string | null
}

/**
 * One row of a pod leaderboard. Pod players include guests, who have no
 * account: their username is null and their row links nowhere.
 */
export type LeaderboardEntry = {
  /** Pod player id */
  id: string
  /** Account username, or null for a guest */
  username: string | null
  displayName: string
  avatarUrl: string | null
  rating: number
  matchesPlayed: number
  wins: number
  winRate: number
  rank: number
  /** Set on a single format's row; absent on the combined row */
  formatSlug?: string
  formatName?: string
}
