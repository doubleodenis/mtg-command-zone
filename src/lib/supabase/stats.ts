/**
 * Player stats queries
 *
 * Raw stats (games, wins, win rate) added up across every pod. Ratings are
 * per pod: see pod-ratings.ts.
 */

import type { SupabaseClient } from '@supabase/supabase-js'
import type { Database } from '@/types/database.types'
import type { Result } from '@/types'
import type { PlayerStats, FormatStats } from '@/types/profile'
import { calculateStreaks, type Streaks } from '@/lib/streaks'

/**
 * Get user stats using the database function
 */
export async function getUserStats(
  client: SupabaseClient<Database>,
  userId: string,
  formatId?: string,
  collectionId?: string
): Promise<Result<PlayerStats>> {
  const { data, error } = await client.rpc('get_user_stats', {
    p_user_id: userId,
    p_format_id: formatId,
    p_collection_id: collectionId,
  })

  if (error) {
    return { success: false, error: error.message }
  }

  // The function returns a TABLE (array) - get first row
  const rows = data as unknown as Array<{
    total_matches: number
    wins: number
    losses: number
    win_rate: number
  }> | null

  const stats = rows?.[0]

  if (!stats) {
    return {
      success: true,
      data: {
        totalMatches: 0,
        wins: 0,
        losses: 0,
        winRate: 0,
        currentStreak: 0,
        longestWinStreak: 0,
      },
    }
  }

  return {
    success: true,
    data: {
      totalMatches: stats.total_matches,
      wins: stats.wins,
      losses: stats.losses,
      winRate: stats.win_rate,
      // These aren't provided by the DB function yet - use defaults
      currentStreak: 0,
      longestWinStreak: 0,
    },
  }
}

/**
 * A player's streaks over the same games getUserStats counts: every pod the
 * viewer can see, confirmed seats only.
 */
export async function getUserStreaks(
  client: SupabaseClient<Database>,
  userId: string
): Promise<Result<Streaks>> {
  const { data, error } = await client
    .from('match_participants')
    .select('match_id, is_winner, match:matches!inner(played_at)')
    .eq('user_id', userId)
    .not('confirmed_at', 'is', null)
    .order('match(played_at)', { ascending: false })
    .order('match_id', { ascending: false })

  if (error) {
    return { success: false, error: error.message }
  }

  // Newest first from the database, so a row limit drops the oldest games
  return { success: true, data: calculateStreaks(data.map((p) => p.is_winner).reverse()) }
}

/**
 * Get format-specific stats for a user
 */
export async function getFormatStats(
  client: SupabaseClient<Database>,
  userId: string,
  collectionId?: string
): Promise<Result<FormatStats[]>> {
  // Get all formats
  const { data: formats, error: formatsError } = await client
    .from('formats')
    .select('id, name, slug')
    .eq('is_active', true)

  if (formatsError) {
    return { success: false, error: formatsError.message }
  }

  // Get stats for each format
  const statsPromises = formats.map(async (format) => {
    const statsResult = await getUserStats(
      client,
      userId,
      format.id,
      collectionId
    )

    const baseStats = statsResult.success
      ? statsResult.data
      : {
          totalMatches: 0,
          wins: 0,
          losses: 0,
          winRate: 0,
          currentStreak: 0,
          longestWinStreak: 0,
        }

    return {
      ...baseStats,
      formatId: format.id,
      formatName: format.name,
    }
  })

  const allStats = await Promise.all(statsPromises)

  // Filter out formats with no matches
  const activeStats = allStats.filter((s) => s.totalMatches > 0)

  return { success: true, data: activeStats }
}
