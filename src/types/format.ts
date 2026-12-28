/**
 * Format types - game format configuration
 */

import type { UUID } from './common'

/**
 * Win condition types for formats
 */
export type WinConditionType = 'last_standing' | 'eliminate_team' | 'eliminate_targets'

/**
 * Format slug identifiers
 */
export type FormatSlug = '1v1' | '2v2' | '3v3' | '2hd' | 'ffa' | 'pentagram'

/**
 * Base format record (maps to formats table)
 */
export type Format = {
  id: UUID
  name: string
  slug: FormatSlug
  minPlayers: number
  maxPlayers: number | null
  hasTeams: boolean
  winConditionType: WinConditionType
  config: FormatConfig
  isActive: boolean
}

/**
 * Format summary for selection UI
 */
export type FormatSummary = Pick<Format, 'id' | 'name' | 'slug' | 'minPlayers' | 'maxPlayers' | 'hasTeams'>

// ============================================
// Format Configuration - Discriminated Unions
// ============================================

/**
 * Format-specific configuration stored in formats.config jsonb
 * Defines the expected shape of match_data and participant_data for each format
 */
export type FormatConfig =
  | FormatConfig1v1
  | FormatConfig2v2
  | FormatConfig3v3
  | FormatConfig2hd
  | FormatConfigFFA
  | FormatConfigPentagram

/**
 * 1v1 format config
 */
export type FormatConfig1v1 = {
  format: '1v1'
  teamCount: 2
  playersPerTeam: 1
}

/**
 * 2v2 format config
 */
export type FormatConfig2v2 = {
  format: '2v2'
  teamCount: 2
  playersPerTeam: 2
}

/**
 * 3v3 format config
 */
export type FormatConfig3v3 = {
  format: '3v3'
  teamCount: 2
  playersPerTeam: 3
}

/**
 * Two-Headed Dragon format config: teams of 2, usually one team against
 * another, or free-for-all between 3 or 4 teams
 */
export type FormatConfig2hd = {
  format: '2hd'
  teamCount: null
  playersPerTeam: 2
  /** The team is rated as one side: its average rating against the other teams' */
  rateBy: 'team'
}

/**
 * FFA (Free For All) format config
 */
export type FormatConfigFFA = {
  format: 'ffa'
  teamCount: null
  playersPerTeam: null
}

/**
 * Pentagram format config with adjacency rules
 */
export type FormatConfigPentagram = {
  format: 'pentagram'
  playerCount: 5
  /**
   * Adjacency map: for each seat position (0-4), lists the indices of adjacent (ally) seats
   * Non-adjacent seats are enemies
   */
  adjacencyMap: Record<number, [number, number]>
  /** 'split': two winners share one win in the ratings; otherwise each gets a full win */
  winCredit?: 'split'
}

// ============================================
// Match-level Data - Discriminated Unions
// ============================================

/**
 * Format-specific match-level metadata stored in matches.match_data jsonb
 */
export type MatchData =
  | MatchDataSimple
  | MatchDataTeam
  | MatchDataPentagram

/**
 * Match data for FFA - no additional data needed
 */
export type MatchDataSimple = {
  format: 'ffa' | '1v1'
}

/**
 * Match data for team formats (2v2, 3v3, Two-Headed Dragon)
 */
export type MatchDataTeam = {
  format: '2v2' | '3v3' | '2hd'
  teams: {
    [teamId: string]: {
      name?: string
    }
  }
}

/**
 * Match data for Pentagram - records seating arrangement
 */
export type MatchDataPentagram = {
  format: 'pentagram'
  /**
   * Seating order - participant IDs in clockwise order around the star
   * Position in array determines adjacency relationships
   */
  seatingOrder: [UUID, UUID, UUID, UUID, UUID]
}

// ============================================
// Participant-level Data - Discriminated Unions
// ============================================

/**
 * Format-specific participant-level metadata stored in match_participants.participant_data jsonb
 */
export type ParticipantData =
  | ParticipantDataSimple
  | ParticipantDataTeam
  | ParticipantDataPentagram

/**
 * Participant data for FFA and 1v1 - no additional data
 */
export type ParticipantDataSimple = {
  format: 'ffa' | '1v1'
}

/**
 * Participant data for team formats
 */
export type ParticipantDataTeam = {
  format: '2v2' | '3v3' | '2hd'
  teamId: string
}

/**
 * Participant data for Pentagram
 */
export type ParticipantDataPentagram = {
  format: 'pentagram'
  seatPosition: 0 | 1 | 2 | 3 | 4
  /**
   * IDs of this player's target opponents (non-adjacent players)
   * Derived from seating position but stored explicitly for query convenience
   */
  targetParticipantIds: [UUID, UUID]
  /**
   * IDs of this player's allies (adjacent players)
   */
  allyParticipantIds: [UUID, UUID]
}

// ============================================
// Default Pentagram Adjacency Map
// ============================================

/**
 * Standard pentagram adjacency: each player's allies are the two adjacent seats
 * Position 0's allies are 1 and 4, enemies are 2 and 3, etc.
 */
export const PENTAGRAM_ADJACENCY_MAP: Record<number, [number, number]> = {
  0: [1, 4],
  1: [0, 2],
  2: [1, 3],
  3: [2, 4],
  4: [3, 0],
}

/**
 * Get enemy positions for a given seat in pentagram
 */
export function getPentagramEnemies(seatPosition: number): [number, number] {
  const allies = PENTAGRAM_ADJACENCY_MAP[seatPosition]
  const allPositions = [0, 1, 2, 3, 4]
  const enemies = allPositions.filter(p => p !== seatPosition && !allies.includes(p))
  return enemies as [number, number]
}

// ============================================
// Teams
// ============================================

/** Seats per team for formats with teams; seats fill teams in order */
const TEAM_SIZE: Partial<Record<FormatSlug, number>> = {
  '1v1': 1,
  '2v2': 2,
  '3v3': 3,
  '2hd': 2,
}

/** Players on each team, or null for formats without teams */
export function getTeamSize(slug: FormatSlug): number | null {
  return TEAM_SIZE[slug] ?? null
}

/** The team ("A", "B", ...) a seat plays on, or null for formats without teams */
export function getTeamId(slug: FormatSlug, seatIndex: number): string | null {
  const size = getTeamSize(slug)
  return size === null ? null : String.fromCharCode(65 + Math.floor(seatIndex / size))
}

export type SeatInfo = {
  team: string | null
  /** Pentagram only: 0 to 4 around the table */
  seatPosition?: number | null
}

/**
 * How two seats in the same game stand to each other. In Pentagram your
 * neighbours are allies and the two seats across are enemies; in team formats
 * your team is; everyone else is an enemy.
 */
export function getSeatRelationship(slug: string, a: SeatInfo, b: SeatInfo): 'teammate' | 'enemy' {
  if (slug === 'pentagram') {
    if (a.seatPosition == null || b.seatPosition == null) return 'enemy'
    return PENTAGRAM_ADJACENCY_MAP[a.seatPosition]?.includes(b.seatPosition) ? 'teammate' : 'enemy'
  }
  return a.team !== null && a.team === b.team ? 'teammate' : 'enemy'
}

/**
 * Why a result can't be right for the format, or null when it can. `seats` is
 * the number of players and `winners` the winning seats' indexes.
 */
export function getResultError(slug: FormatSlug, seats: number, winners: number[]): string | null {
  const size = getTeamSize(slug)
  if (size !== null) {
    if (seats % size !== 0) return `Every team needs ${size} players`
    const teams = new Set(winners.map((i) => getTeamId(slug, i)))
    if (teams.size > 1) return 'Only one team can win'
    if (winners.length > 0 && winners.length !== size) return 'A team wins or loses together'
  }
  if (slug === 'pentagram') {
    const enemiesBothWon = winners.some((a) =>
      winners.some((b) => a !== b && getPentagramEnemies(a).includes(b)),
    )
    if (enemiesBothWon) return "Two enemies can't both win"
  }
  return null
}
