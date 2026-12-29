/**
 * Common utility types used throughout the application
 */

/**
 * UUID string type alias for clarity
 */
export type UUID = string

/**
 * ISO 8601 date string type alias
 */
export type ISODateString = string

/**
 * Result type for application-layer functions
 * Provides a consistent pattern for handling success/error cases
 */
export type Result<T> =
  | { success: true; data: T }
  | { success: false; error: string }

/**
 * Async result type for promise-returning functions
 */
export type AsyncResult<T> = Promise<Result<T>>

/**
 * Pagination parameters for list queries
 */
export type PaginationParams = {
  page?: number
  pageSize?: number
}

/**
 * Paginated response wrapper
 */
export type PaginatedResponse<T> = {
  data: T[]
  total: number
  page: number
  pageSize: number
  totalPages: number
}

/**
 * Sort direction for ordered queries
 */
export type SortDirection = 'asc' | 'desc'

/**
 * Generic sort parameters
 */
export type SortParams<T extends string> = {
  sortBy: T
  sortDirection: SortDirection
}

/**
 * Color identity for MTG decks
 */
export type ColorIdentity = ('W' | 'U' | 'B' | 'R' | 'G')[]

/**
 * Commander bracket, 1-5, as Wizards defines them since December 14, 2026:
 * https://magic.wizards.com/en/news/announcements/commander-brackets-beta-update-december-14-2026
 */
export type Bracket = 1 | 2 | 3 | 4 | 5

/**
 * Every bracket, lowest first
 */
export const BRACKETS: readonly Bracket[] = [1, 2, 3, 4, 5]

export function isBracket(value: number): value is Bracket {
  return (BRACKETS as readonly number[]).includes(value)
}

/**
 * Default bracket used when not specified
 */
export const DEFAULT_BRACKET: Bracket = 2

/**
 * Human-readable bracket names for display
 */
export const BRACKET_NAMES: Record<Bracket, string> = {
  1: 'Exhibition',
  2: 'Battlecruiser',
  3: 'Clash',
  4: 'High-Power',
  5: 'Unlimited',
}

/**
 * How many turns a game is expected to last and the Game Changers allowed,
 * for pickers and tooltips
 */
export const BRACKET_DESCRIPTIONS: Record<Bracket, string> = {
  1: '~9 turns, no Game Changers',
  2: '~8 turns, no Game Changers',
  3: '~7 turns, up to 3 Game Changers',
  4: '~5 turns, up to 6 Game Changers',
  5: 'Any speed, any Game Changers',
}

/**
 * All bracket options for selectors and dropdowns
 */
export const BRACKET_OPTIONS: { value: Bracket; label: string; description: string }[] = BRACKETS.map(
  (value) => ({ value, label: BRACKET_NAMES[value], description: BRACKET_DESCRIPTIONS[value] }),
)
