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
