import Link from 'next/link'
import { ordinal, rankClass } from '@/lib/rank'
import { cn } from '@/lib/utils'
import type { CollectionActivity } from '@/types'
import { RatingHistoryChart } from '@/components/features/rating-history-chart'

type PodStandingRowProps = {
  activity: CollectionActivity
  /** Narrow column (dashboard sidebar): drops the games column */
  compact?: boolean
  /** The pod's line color on the home rating chart (compact only) */
  color?: string
  /** Combined rating after each game, for a small trend line (compact only) */
  trend?: { playedAt: string; rating: number }[]
}

function shortDate(iso: string): string {
  return new Date(iso).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })
}

/**
 * One pod on the dashboard: where you stand (rank and rating), your record
 * there, and anything waiting on you. Rows stack inside one card.
 */
export function PodStandingRow({ activity, compact = false, color, trend }: PodStandingRowProps) {
  const { collection, userStats } = activity
  const waiting = userStats.unconfirmedMatchCount + userStats.pendingApprovalCount

  if (compact) {
    // Sidebar: the pod's name gets its own line, the numbers sit under it.
    return (
      <Link
        href={`/collections/${collection.id}`}
        className="block px-4 py-3 transition-colors hover:bg-bg-raised/60"
      >
        <div className="flex items-center gap-2">
          {color && <span className="h-2 w-2 shrink-0 rounded-full" style={{ background: color }} aria-hidden />}
          <span className="truncate font-bold text-text-1">{collection.name}</span>
          {waiting > 0 && (
            <span className="shrink-0 rounded-[5px] border border-gold-ring bg-gold-subtle px-1.5 text-[11px] font-semibold leading-4 text-gold">
              {waiting} waiting
            </span>
          )}
          {trend && trend.length > 1 && color && (
            <div className="ml-auto h-6 w-16 shrink-0" aria-hidden>
              <RatingHistoryChart series={[{ name: collection.name, color, points: trend.slice(-20) }]} height={24} sparkline />
            </div>
          )}
        </div>
        <div className="mt-2 flex items-end gap-4">
          <div className="min-w-0 flex-1">
            <p
              className={cn(
                'font-display text-2xl font-bold leading-none',
                userStats.rank ? rankClass(userStats.rank) : 'text-text-3'
              )}
            >
              {userStats.rank ? ordinal(userStats.rank) : '–'}
            </p>
            <p className="mt-1 text-xs text-text-3">
              {userStats.rank ? `of ${userStats.rankedCount}` : 'unranked'}
            </p>
          </div>
          <div className="text-right">
            <p className="font-display text-base font-semibold tabular-nums text-text-1">{userStats.gamesPlayed}</p>
            <p className="text-xs text-text-3">{userStats.gamesPlayed === 1 ? 'game' : 'games'}</p>
          </div>
          <div className="text-right">
            <p className="font-display text-base font-semibold tabular-nums text-text-1">{userStats.winRate}%</p>
            <p className="text-xs text-text-3">WR</p>
          </div>
          <div className="text-right">
            <p className="font-display text-2xl font-bold leading-none tabular-nums text-text-1">
              {userStats.rating.toLocaleString()}
            </p>
            <p className="mt-1 text-xs text-text-3">rating</p>
          </div>
        </div>
      </Link>
    )
  }

  return (
    <Link
      href={`/collections/${collection.id}`}
      className="flex items-center gap-3 px-4 py-3 transition-colors hover:bg-bg-raised/60"
    >
      <span
        className={cn(
          'w-9 shrink-0 font-display text-sm font-bold sm:w-11 sm:text-base',
          userStats.rank ? rankClass(userStats.rank) : 'text-text-3'
        )}
      >
        {userStats.rank ? ordinal(userStats.rank) : '–'}
      </span>
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-2">
          <span className="truncate font-bold text-text-1">{collection.name}</span>
          {waiting > 0 && (
            <span className="shrink-0 rounded-[5px] border border-gold-ring bg-gold-subtle px-1.5 text-[11px] font-semibold leading-4 text-gold">
              {waiting} waiting
            </span>
          )}
        </div>
        <p className="flex gap-3 truncate text-sm text-text-2">
          <span className="tabular-nums">{userStats.rank ? `${userStats.rankedCount} ranked` : 'Unranked'}</span>
          {userStats.lastPlayedAt && (
            <span className="text-text-3 tabular-nums">{shortDate(userStats.lastPlayedAt)}</span>
          )}
        </p>
      </div>
      <div className="hidden w-16 shrink-0 text-right sm:block">
        <p className="font-display text-base font-semibold tabular-nums text-text-1">{userStats.gamesPlayed}</p>
        <p className="text-xs text-text-3">{userStats.gamesPlayed === 1 ? 'game' : 'games'}</p>
      </div>
      <div className="w-12 shrink-0 text-right sm:w-16">
        <p className="font-display text-base font-semibold tabular-nums text-text-1">{userStats.winRate}%</p>
        <p className="text-xs text-text-3">WR</p>
      </div>
      <div className="w-20 shrink-0 text-right sm:w-24">
        <p className="font-display text-lg font-bold tabular-nums text-text-1 sm:text-2xl">{userStats.rating.toLocaleString()}</p>
        <p className="text-xs text-text-3">rating</p>
      </div>
    </Link>
  )
}
