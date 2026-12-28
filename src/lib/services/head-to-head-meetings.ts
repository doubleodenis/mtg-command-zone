/**
 * Rivalry Timeline — Pure Functions
 *
 * Computes the shared-match timeline data behind the "Compared to you" rivalry
 * chart and streak/trend tiles. Pure, no Supabase — the caller (getHeadToHeadComparison
 * in stats.ts) fetches the rows and passes them in, mirroring how src/lib/rating.ts
 * separates algorithm from data access.
 */

import { areTeammates } from '@/types/format'

export type SharedMatchInfo = {
  matchId: string
  playedAt: string
  formatSlug: string
  formatName: string
  isWin: boolean
}

export type RatingHistoryRow = {
  matchId: string
  userId: string
  ratingAfter: number
  ratingBefore: number
}

export type Meeting = {
  matchId: string
  playedAt: string
  formatSlug: string
  formatName: string
  isWin: boolean
  yourRating: number
  yourRatingBefore: number
  opponentRating: number
}

/** Your result against one player over some games. A tie is a game you both won as opponents. */
export type VersusRecord = {
  wins: number
  losses: number
  ties: number
  matchesPlayed: number
  /** Share of the games that weren't ties */
  winRate: number
}

export type RivalryStreak = { count: number; result: 'W' | 'L' }

export type RatingGapTrend = { current: number; past: number; daysSpan: number }

const MAX_MEETINGS = 12
const THIRTY_DAYS_MS = 30 * 24 * 60 * 60 * 1000

type VersusSeat = { team: string | null; isWinner: boolean }

/**
 * How one shared game went for you against (or with) the other player. Two
 * opponents can both win, as Pentagram neighbours do when their enemies fall
 * together: neither beat the other, so that's a tie.
 */
export function getVersusOutcome(you: VersusSeat, them: VersusSeat): 'win' | 'loss' | 'tie' {
  if (!you.isWinner) return 'loss'
  return them.isWinner && !areTeammates(you.team, them.team) ? 'tie' : 'win'
}

export function buildVersusRecord(outcomes: ('win' | 'loss' | 'tie')[]): VersusRecord {
  const count = (outcome: 'win' | 'loss' | 'tie') => outcomes.filter((o) => o === outcome).length
  const wins = count('win')
  const losses = count('loss')
  return {
    wins,
    losses,
    ties: count('tie'),
    matchesPlayed: outcomes.length,
    winRate: wins + losses > 0 ? Math.round((wins / (wins + losses)) * 100) : 0,
  }
}

/**
 * Build the last (up to 12) shared meetings with confirmed ratings for both
 * players, oldest first. Matches without a pod rating history row for both
 * players (not rated yet) are excluded.
 */
export function buildMeetings(
  sharedMatches: SharedMatchInfo[],
  ratingRows: RatingHistoryRow[],
  currentUserId: string,
  targetUserId: string
): Meeting[] {
  const ratingsByMatch = new Map<
    string,
    { yours?: number; yoursBefore?: number; opponent?: number }
  >()
  for (const row of ratingRows) {
    const entry = ratingsByMatch.get(row.matchId) ?? {}
    if (row.userId === currentUserId) {
      // A match belongs to one pod, so there is one row per player per match.
      entry.yours = row.ratingAfter
      entry.yoursBefore = row.ratingBefore
    }
    if (row.userId === targetUserId) entry.opponent = row.ratingAfter
    ratingsByMatch.set(row.matchId, entry)
  }

  const meetings: Meeting[] = []
  for (const m of sharedMatches) {
    const ratings = ratingsByMatch.get(m.matchId)
    if (
      !ratings ||
      ratings.yours === undefined ||
      ratings.yoursBefore === undefined ||
      ratings.opponent === undefined
    )
      continue
    meetings.push({
      matchId: m.matchId,
      playedAt: m.playedAt,
      formatSlug: m.formatSlug,
      formatName: m.formatName,
      isWin: m.isWin,
      yourRating: ratings.yours,
      yourRatingBefore: ratings.yoursBefore,
      opponentRating: ratings.opponent,
    })
  }

  meetings.sort((a, b) => new Date(a.playedAt).getTime() - new Date(b.playedAt).getTime())
  return meetings.slice(-MAX_MEETINGS)
}

/**
 * Consecutive same-outcome shared matches, counting back from the most recent.
 * Rivalry-specific: only looks at matches between these two players, unlike the
 * (currently unimplemented) cross-format "best streak" stat.
 */
export function calculateRivalryStreak(
  sharedMatches: Pick<SharedMatchInfo, 'playedAt' | 'isWin'>[]
): RivalryStreak | null {
  if (sharedMatches.length === 0) return null

  const sorted = [...sharedMatches].sort(
    (a, b) => new Date(b.playedAt).getTime() - new Date(a.playedAt).getTime()
  )
  const result: 'W' | 'L' = sorted[0].isWin ? 'W' : 'L'

  let count = 0
  for (const m of sorted) {
    const outcome: 'W' | 'L' = m.isWin ? 'W' : 'L'
    if (outcome !== result) break
    count++
  }

  return { count, result }
}

/**
 * Rating-gap trend derived purely from the meetings already fetched for the
 * chart. `past` is the meeting closest to (but not inside) the 30-day cutoff
 * from the latest meeting — not the single oldest meeting in the array.
 * Returns null if no meeting is old enough to compare against.
 */
export function calculateRatingGapTrend(meetings: Meeting[]): RatingGapTrend | null {
  if (meetings.length < 2) return null

  const latest = meetings[meetings.length - 1]
  const latestTime = new Date(latest.playedAt).getTime()
  const cutoff = latestTime - THIRTY_DAYS_MS

  let past: Meeting | null = null
  for (const meeting of meetings) {
    if (new Date(meeting.playedAt).getTime() <= cutoff) {
      past = meeting
    }
  }
  if (!past) return null

  const current = latest.yourRating - latest.opponentRating
  const pastGap = past.yourRating - past.opponentRating
  const daysSpan = Math.round((latestTime - new Date(past.playedAt).getTime()) / (24 * 60 * 60 * 1000))

  return { current, past: pastGap, daysSpan }
}
