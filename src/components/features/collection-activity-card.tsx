import Link from 'next/link'
import { RatingDelta } from '@/components/ui'
import { ordinal, rankClass } from '@/lib/rank'
import { cn } from '@/lib/utils'
import type { CollectionActivity } from '@/types'

type PodStandingRowProps = {
  activity: CollectionActivity
}

function shortDate(iso: string): string {
  return new Date(iso).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })
}

/**
 * One pod on the dashboard: where you stand (rank and rating), your record
 * there, and anything waiting on you. Rows stack inside one card.
 */
export function PodStandingRow({ activity }: PodStandingRowProps) {
  const { collection, userStats } = activity
  const waiting = userStats.unconfirmedMatchCount + userStats.pendingApprovalCount

  return (
    <Link
      href={`/collections/${collection.id}`}
      className="flex items-center gap-3 px-4 py-3 transition-colors hover:bg-bg-raised/60"
    >
      <span
        className={cn(
          'w-9 shrink-0 font-display text-sm font-bold',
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
        <p className="truncate text-sm text-text-2">
          {userStats.rank ? `${ordinal(userStats.rank)} of ${userStats.rankedCount}` : 'No rated games yet'}
          {userStats.lastPlayedAt && (
            <span className="text-text-3">{`, last game ${shortDate(userStats.lastPlayedAt)}`}</span>
          )}
        </p>
      </div>
      <div className="hidden w-14 shrink-0 text-right sm:block">
        <p className="font-data text-sm text-text-1">{userStats.gamesPlayed}</p>
        <p className="text-xs text-text-3">games</p>
      </div>
      <div className="w-12 shrink-0 text-right">
        <p className="font-data text-sm text-text-1">{userStats.winRate}%</p>
        <p className="text-xs text-text-3">WR</p>
      </div>
      <div className="w-20 shrink-0 text-right">
        <p className="font-data text-base font-medium text-text-1">{userStats.rating.toLocaleString()}</p>
        {userStats.ratingDelta !== 0 ? (
          <RatingDelta delta={userStats.ratingDelta} size="sm" className="font-data text-xs" />
        ) : (
          <p className="text-xs text-text-3">rating</p>
        )}
      </div>
    </Link>
  )
}
