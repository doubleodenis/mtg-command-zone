/**
 * Rating Algorithm — Pure Functions
 *
 * Pod ratings are computed by the database (migration 034,
 * _replay_pod_ratings). This module is the same formula in TypeScript, kept
 * for unit tests and so the rules are readable in one place. If you change
 * the formula, change both and keep the parity tests passing.
 *
 * For every seat at the table:
 *   effective rating = rating + 100 × (deck bracket − 2)
 *   expected         = 10^(effective/400) / Σ 10^(effective_i/400) over the table
 *   delta            = round(K × (actual − expected)), actual = 1 for a win
 * Every seat moves from the ratings everyone had before the game.
 *
 * In Two-Headed Dragon a team is one side: it plays at its players' average
 * effective rating, and expected is the team's share against the other teams.
 * In Pentagram two neighbours can win together; they share the win (½ each).
 * The database reads both rules from formats.config (migration 042).
 */

import type { Bracket } from '@/types/common'
import { RATING_CONFIG } from '@/types/rating'

/**
 * K factor from the games a player had already played in this pod and
 * format before this game: 32 up to 20, 24 up to 50, then 16.
 */
export function getKFactor(matchesPlayed: number): number {
  for (const threshold of RATING_CONFIG.kFactorThresholds) {
    if (matchesPlayed <= threshold.maxMatches) {
      return threshold.k
    }
  }
  return RATING_CONFIG.kFactorThresholds[RATING_CONFIG.kFactorThresholds.length - 1].k
}

/**
 * A deck's bracket counts as rating: each bracket above 2 plays as
 * 100 rating stronger, each below as 100 weaker.
 */
export function effectiveRating(rating: number, bracket: Bracket = RATING_CONFIG.defaultBracket): number {
  return rating + RATING_CONFIG.bracketStep * (bracket - RATING_CONFIG.defaultBracket)
}

/**
 * Expected share of the win (N-player Elo).
 */
export function calculateExpectedScore(playerRating: number, allRatings: number[]): number {
  const factor = (rating: number) => Math.pow(10, rating / 400)
  const total = allRatings.reduce((sum, r) => sum + factor(r), 0)
  return factor(playerRating) / total
}

export type GameSeat = {
  rating: number
  /** Games already played in this pod and format */
  matchesPlayed: number
  /** The seat's bracket, locked when the game was logged (2 when none was given) */
  bracket?: Bracket
  isWinner: boolean
  /** The seat's team, in formats rated by team; without it the seat plays alone */
  team?: string
}

export type RateGameOptions = {
  /** Several winning sides share one win instead of getting a full win each */
  splitWin?: boolean
}

export type SeatResult = {
  expected: number
  kFactor: number
  delta: number
  ratingAfter: number
}

/**
 * Rate one game. Returns one result per seat, in the same order.
 */
export function rateGame(seats: GameSeat[], options: RateGameOptions = {}): SeatResult[] {
  const sideOf = seats.map((seat, i) => (seat.team === undefined ? `seat:${i}` : `team:${seat.team}`))
  const sides = [...new Set(sideOf)]
  const strengths = sides.map((side) => {
    const players = seats.filter((_, i) => sideOf[i] === side)
    return players.reduce((sum, p) => sum + effectiveRating(p.rating, p.bracket), 0) / players.length
  })
  const winningSides = new Set(sideOf.filter((_, i) => seats[i].isWinner)).size

  return seats.map((seat, i) => {
    const expected = calculateExpectedScore(strengths[sides.indexOf(sideOf[i])], strengths)
    const kFactor = getKFactor(seat.matchesPlayed)
    const actual = !seat.isWinner ? 0 : options.splitWin ? 1 / winningSides : 1
    const delta = Math.round(kFactor * (actual - expected))
    return { expected, kFactor, delta, ratingAfter: seat.rating + delta }
  })
}

// ============================================
// Display helpers
// ============================================

/**
 * Format a rating delta for display with sign
 * e.g., +12, −8 (uses proper minus sign, not hyphen)
 */
export function formatRatingDelta(delta: number): string {
  if (delta > 0) return `+${delta}`
  if (delta < 0) return `−${Math.abs(delta)}` // Using proper minus sign (U+2212)
  return '0'
}

/**
 * Get the rating tier label based on current rating
 */
export function getRatingTier(rating: number): string {
  if (rating >= 1400) return 'Mythic'
  if (rating >= 1200) return 'Diamond'
  if (rating >= 1000) return 'Gold'
  if (rating >= 800) return 'Silver'
  return 'Bronze'
}

/**
 * Calculate ordinal rank suffix (1st, 2nd, 3rd, etc.)
 */
export function getOrdinalSuffix(n: number): string {
  const s = ['th', 'st', 'nd', 'rd']
  const v = n % 100
  return n + (s[(v - 20) % 10] || s[v] || s[0])
}
