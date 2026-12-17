/**
 * Rating types - Elo-style ratings kept per pod
 *
 * Every pod player (members and guests) has one rating per format in each
 * pod, plus a combined rating: the games-weighted average of their format
 * ratings in that pod. The database rebuilds them (migration 034).
 */

import type { Bracket, ISODateString, UUID } from './common'

/**
 * Rating configuration constants. The database uses the same numbers
 * (supabase/migrations/034_pod_ratings.sql, _replay_pod_ratings).
 */
export const RATING_CONFIG = {
  defaultRating: 1000,
  defaultBracket: 2 as Bracket,
  /** Rating added per bracket above 2 (taken away below 2) */
  bracketStep: 100,
  kFactorThresholds: [
    { maxMatches: 20, k: 32 },
    { maxMatches: 50, k: 24 },
    { maxMatches: Infinity, k: 16 },
  ],
} as const

/**
 * A pod player's rating in one format (maps to pod_ratings)
 */
export type PodFormatRating = {
  podPlayerId: UUID
  collectionId: UUID
  formatId: UUID
  formatName: string
  formatSlug: string
  rating: number
  matchesPlayed: number
  wins: number
}

/**
 * A registered player's standing in one pod: the combined rating plus
 * each format's rating.
 */
export type PodStanding = {
  podPlayerId: UUID
  collectionId: UUID
  collectionName: string
  rating: number
  matchesPlayed: number
  wins: number
  formats: PodFormatRating[]
}

/**
 * Rating delta display info
 */
export type RatingDelta = {
  before: number
  after: number
  delta: number
  isPositive: boolean
}

/**
 * One rated game for a pod player (maps to pod_rating_history)
 */
export type PodRatingChange = {
  podPlayerId: UUID
  matchId: UUID
  formatId: UUID
  ratingBefore: number
  ratingAfter: number
  delta: number
  isWin: boolean
  playedAt: ISODateString
}
