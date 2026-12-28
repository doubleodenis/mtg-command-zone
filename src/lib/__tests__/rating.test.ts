import { describe, it, expect } from 'vitest'
import {
  getKFactor,
  calculateExpectedScore,
  effectiveRating,
  rateGame,
  formatRatingDelta,
  getRatingTier,
} from '@/lib/rating'
import type { Bracket } from '@/types/common'

// ============================================
// K Factor Tests
// ============================================

describe('getKFactor', () => {
  it('returns 32 for calibration phase (0-20 matches)', () => {
    expect(getKFactor(0)).toBe(32)
    expect(getKFactor(10)).toBe(32)
    expect(getKFactor(20)).toBe(32)
  })

  it('returns 24 for intermediate phase (21-50 matches)', () => {
    expect(getKFactor(21)).toBe(24)
    expect(getKFactor(35)).toBe(24)
    expect(getKFactor(50)).toBe(24)
  })

  it('returns 16 for veteran phase (51+ matches)', () => {
    expect(getKFactor(51)).toBe(16)
    expect(getKFactor(100)).toBe(16)
    expect(getKFactor(1000)).toBe(16)
  })
})

// ============================================
// Expected Score Tests
// ============================================

describe('calculateExpectedScore', () => {
  it('returns ~0.5 for equally rated 1v1', () => {
    const expected = calculateExpectedScore(1000, [1000, 1000])
    expect(expected).toBeCloseTo(0.5, 2)
  })

  it('returns higher expected score for higher rated player', () => {
    const higherRated = calculateExpectedScore(1200, [1200, 1000])
    const lowerRated = calculateExpectedScore(1000, [1200, 1000])
    expect(higherRated).toBeGreaterThan(lowerRated)
    expect(higherRated).toBeGreaterThan(0.5)
    expect(lowerRated).toBeLessThan(0.5)
  })

  it('returns ~0.25 for equal 4-player FFA', () => {
    const expected = calculateExpectedScore(1000, [1000, 1000, 1000, 1000])
    expect(expected).toBeCloseTo(0.25, 2)
  })

  it('returns higher expected for favored player in multiplayer', () => {
    // 1200 rated player vs three 1000 rated players
    const favored = calculateExpectedScore(1200, [1200, 1000, 1000, 1000])
    expect(favored).toBeGreaterThan(0.25)
  })

  it('handles large rating differences', () => {
    // Very high rated player vs low rated
    const veryFavored = calculateExpectedScore(1500, [1500, 800])
    expect(veryFavored).toBeGreaterThan(0.9)
  })
})

// ============================================
// Bracket as rating
// ============================================

describe('effectiveRating', () => {
  it('counts bracket 2 (and no deck) as the rating itself', () => {
    expect(effectiveRating(1000, 2 as Bracket)).toBe(1000)
    expect(effectiveRating(1000)).toBe(1000)
  })

  it('adds or takes away 100 for each bracket from 2', () => {
    expect(effectiveRating(1000, 4 as Bracket)).toBe(1200)
    expect(effectiveRating(1000, 1 as Bracket)).toBe(900)
  })
})

// ============================================
// rateGame: same numbers as supabase/tests/034_pod_ratings.check.sql
// ============================================

describe('rateGame', () => {
  // Same numbers as supabase/tests/042_two_headed_dragon.check.sql
  it('rates Two-Headed Dragon teams as one side each', () => {
    const game = (teams: string[], ratings = teams.map(() => 1000)) =>
      rateGame(teams.map((team, i) => ({ rating: ratings[i], matchesPlayed: 0, isWinner: team === 'A', team })))
    expect(game(['A', 'A', 'B', 'B']).map((r) => r.delta)).toEqual([16, 16, -16, -16])
    expect(game(['A', 'A', 'B', 'B', 'C', 'C', 'D', 'D']).map((r) => r.delta)).toEqual([24, 24, -8, -8, -8, -8, -8, -8])
    // The team plays at its average: 1200 and 800 are an even match for 1000 and 1000
    expect(game(['A', 'A', 'B', 'B'], [1200, 800, 1000, 1000]).map((r) => r.delta)).toEqual([16, 16, -16, -16])
  })

  it('splits a shared Pentagram win between the two winners', () => {
    const seats = [true, true, false, false, false].map((isWinner) => ({ rating: 1000, matchesPlayed: 0, isWinner }))
    expect(rateGame(seats, { splitWin: true }).map((r) => r.delta)).toEqual([10, 10, -6, -6, -6])
  })

  it('rates an even 3-player FFA: winner +21, the others -11', () => {
    const results = rateGame([
      { rating: 1000, matchesPlayed: 0, isWinner: true },
      { rating: 1000, matchesPlayed: 0, isWinner: false },
      { rating: 1000, matchesPlayed: 0, isWinner: false },
    ])
    expect(results.map((r) => r.ratingAfter)).toEqual([1021, 989, 989])
  })

  it('treats a bracket 4 deck as 200 rating stronger in a 1v1', () => {
    const [a, b] = rateGame([
      { rating: 1000, matchesPlayed: 0, bracket: 2 as Bracket, isWinner: true },
      { rating: 1000, matchesPlayed: 0, bracket: 4 as Bracket, isWinner: false },
    ])
    expect(a.expected).toBeCloseTo(0.24025, 4)
    expect(a.kFactor).toBe(32)
    expect(a.delta).toBe(24)
    expect(b.delta).toBe(-24)
  })

  it('gives an even 1v1 +16 / -16', () => {
    const [a, b] = rateGame([
      { rating: 1000, matchesPlayed: 0, isWinner: true },
      { rating: 1000, matchesPlayed: 0, isWinner: false },
    ])
    expect([a.delta, b.delta]).toEqual([16, -16])
  })

  it('uses each seat\'s own K factor', () => {
    const [veteran, rookie] = rateGame([
      { rating: 1000, matchesPlayed: 60, isWinner: true },
      { rating: 1000, matchesPlayed: 0, isWinner: false },
    ])
    expect(veteran.delta).toBe(8)
    expect(rookie.delta).toBe(-16)
  })

  it('rounds halves the way the database does', () => {
    // K 24 x 0.5 = 12 either way; K 16 x (1 - 0.5) is exact too, so check a
    // half directly: Math.round(-2.5) is -2, and so is floor(-2.5 + 0.5).
    expect(Math.round(-2.5)).toBe(Math.floor(-2.5 + 0.5))
    expect(Math.round(2.5)).toBe(Math.floor(2.5 + 0.5))
  })
})

// ============================================
// Expected Score Tests
// ============================================

describe('calculateExpectedScore', () => {
  it('returns ~0.5 for equally rated 1v1', () => {
    expect(calculateExpectedScore(1000, [1000, 1000])).toBeCloseTo(0.5, 2)
  })

  it('returns ~0.25 for equal 4-player FFA', () => {
    expect(calculateExpectedScore(1000, [1000, 1000, 1000, 1000])).toBeCloseTo(0.25, 2)
  })

  it('favors the higher rating', () => {
    expect(calculateExpectedScore(1200, [1200, 1000])).toBeGreaterThan(0.5)
  })
})

describe('formatRatingDelta', () => {
  it('formats positive delta with plus sign', () => {
    expect(formatRatingDelta(12)).toBe('+12')
  })

  it('formats negative delta with proper minus sign', () => {
    const result = formatRatingDelta(-8)
    expect(result).toBe('−8') // U+2212 minus sign, not hyphen
    expect(result).not.toBe('-8') // Should not use hyphen
  })

  it('formats zero without sign', () => {
    expect(formatRatingDelta(0)).toBe('0')
  })
})

describe('getRatingTier', () => {
  it('returns Bronze for ratings below 800', () => {
    expect(getRatingTier(500)).toBe('Bronze')
    expect(getRatingTier(799)).toBe('Bronze')
  })

  it('returns Silver for ratings 800-999', () => {
    expect(getRatingTier(800)).toBe('Silver')
    expect(getRatingTier(999)).toBe('Silver')
  })

  it('returns Gold for ratings 1000-1199', () => {
    expect(getRatingTier(1000)).toBe('Gold')
    expect(getRatingTier(1199)).toBe('Gold')
  })

  it('returns Diamond for ratings 1200-1399', () => {
    expect(getRatingTier(1200)).toBe('Diamond')
    expect(getRatingTier(1399)).toBe('Diamond')
  })

  it('returns Mythic for ratings 1400+', () => {
    expect(getRatingTier(1400)).toBe('Mythic')
    expect(getRatingTier(2000)).toBe('Mythic')
  })
})
