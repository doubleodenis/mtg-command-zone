'use client'

import { useState } from 'react'
import Link from 'next/link'
import { Avatar } from '@/components/ui'
import { cn } from '@/lib/utils'
import { ordinal, rankBadgeClass, rankClass } from '@/lib/rank'
import { RatingDelta } from '@/components/ui/rating-delta'
import type { LeaderboardEntry } from '@/types'

const COMBINED = 'combined'

export type LeaderboardFormat = {
  slug: string
  name: string
  entries: LeaderboardEntry[]
}

const FORMAT_TAB_LABELS: Record<string, string> = {
  ffa: 'FFA',
  '1v1': '1v1',
  pentagram: 'Pentagram',
}

// ============================================================================
// LeaderboardRow
// ============================================================================

interface LeaderboardRowProps {
  entry: LeaderboardEntry
  isYou?: boolean
  /** Show the place as a filled badge (1st gold, 2nd silver, 3rd bronze) instead of colored text */
  rankBadge?: boolean
  /** Rating change from the last game, shown colored after the rating */
  delta?: number
  /**
   * Leave out the small label under each number (games, WR, rating). Use with
   * LeaderboardColumnHeads, which names each column once.
   */
  hideLabels?: boolean
}

// Column widths, shared by the rows and the column heads so they line up.
const COL = {
  games: 'hidden w-16 sm:block', // phones drop games so names fit
  winRate: 'w-12 sm:w-16',
  rating: 'w-14 sm:w-20',
  delta: 'w-9 sm:w-10',
}

/** One header row naming the columns, for rows rendered with hideLabels */
export function LeaderboardColumnHeads({ withDelta = false }: { withDelta?: boolean }) {
  return (
    <div className="flex items-center gap-3 px-4 py-2 text-xs font-semibold text-text-3">
      <span className="min-w-0 flex-1">Player</span>
      <span className={cn('shrink-0 text-right', COL.games)}>Games</span>
      <span className={cn('shrink-0 text-right', COL.winRate)}>WR</span>
      <span className={cn('shrink-0 text-right', COL.rating)}>Rating</span>
      {withDelta && <span className={cn('shrink-0', COL.delta)} aria-hidden />}
    </div>
  )
}

export function LeaderboardRow({
  entry,
  isYou = false,
  rankBadge = false,
  delta,
  hideLabels = false,
}: LeaderboardRowProps) {
  if (hideLabels) {
    return (
      <RowShell entry={entry} isYou={isYou}>
        <RankMark rank={entry.rank} badge={rankBadge} />
        <Avatar src={entry.avatarUrl} fallback={entry.displayName} size="sm" className="hidden sm:flex" />
        <PlayerName entry={entry} isYou={isYou} />
        <p className={cn('shrink-0 text-right font-display text-base font-semibold tabular-nums text-text-1', COL.games)}>
          {entry.matchesPlayed}
        </p>
        <p className={cn('shrink-0 text-right font-display text-base font-semibold tabular-nums text-text-1', COL.winRate)}>
          {entry.winRate}%
        </p>
        <p className={cn('shrink-0 text-right font-display text-lg font-bold tabular-nums text-text-1 sm:text-2xl', COL.rating)}>
          {entry.rating.toLocaleString()}
        </p>
        {delta !== undefined && (
          <span className={cn('shrink-0', COL.delta)}>
            <RatingDelta delta={delta} size="sm" />
          </span>
        )}
      </RowShell>
    )
  }

  return (
    <RowShell entry={entry} isYou={isYou}>
      <RankMark rank={entry.rank} badge={rankBadge} />
      <Avatar src={entry.avatarUrl} fallback={entry.displayName} size="sm" className="hidden sm:flex" />
      <PlayerName entry={entry} isYou={isYou} />
      <div className="hidden w-16 shrink-0 text-right sm:block">
        <p className="font-display text-base font-semibold tabular-nums text-text-1">{entry.matchesPlayed}</p>
        <p className="text-xs text-text-3">{entry.matchesPlayed === 1 ? 'game' : 'games'}</p>
      </div>
      <div className="w-14 shrink-0 text-right sm:w-16">
        <p className="font-display text-base font-semibold tabular-nums text-text-1">{entry.winRate}%</p>
        <p className="text-xs text-text-3">WR</p>
      </div>
      <div className="w-16 shrink-0 text-right sm:w-24">
        <p className="font-display text-lg font-bold tabular-nums text-text-1 sm:text-2xl">{entry.rating.toLocaleString()}</p>
        <p className="text-xs text-text-3 sm:hidden">{entry.matchesPlayed} {entry.matchesPlayed === 1 ? 'game' : 'games'}</p>
        <p className="hidden text-xs text-text-3 sm:block">rating</p>
      </div>
    </RowShell>
  )
}

function RankMark({ rank, badge }: { rank: number; badge: boolean }) {
  if (badge) {
    return (
      <span
        className={cn(
          'inline-flex h-6 w-10 shrink-0 items-center justify-center rounded-md font-display text-xs font-bold sm:text-sm',
          rankBadgeClass(rank),
        )}
      >
        {ordinal(rank)}
      </span>
    )
  }
  return (
    <span className={cn('w-9 shrink-0 font-display text-sm font-bold sm:w-11 sm:text-base', rankClass(rank))}>
      {ordinal(rank)}
    </span>
  )
}

function PlayerName({ entry, isYou }: { entry: LeaderboardEntry; isYou: boolean }) {
  return (
    <div className="min-w-0 flex-1">
      <div className="flex min-w-0 items-center gap-1.5">
        <span className="truncate font-bold text-text-1">{entry.displayName}</span>
        {isYou && (
          <span className="shrink-0 rounded-[5px] bg-accent-fill px-1.5 text-[11px] font-semibold leading-4 text-white">
            You
          </span>
        )}
        {!entry.username && (
          <span className="shrink-0 rounded-[5px] border border-card-border px-1.5 text-[11px] leading-4 text-text-2">
            Guest
          </span>
        )}
      </div>
    </div>
  )
}

function RowShell({
  entry,
  isYou,
  children,
}: {
  entry: LeaderboardEntry
  isYou: boolean
  children: React.ReactNode
}) {
  const className = cn(
    'flex items-center gap-3 px-4 py-3',
    isYou && 'bg-accent-dim',
  )

  // Guests have no profile page, so their row isn't a link.
  if (!entry.username) {
    return <div className={className}>{children}</div>
  }

  return (
    <Link
      href={`/player/${entry.username}`}
      className={cn(className, 'transition-colors hover:bg-bg-raised/60')}
    >
      {children}
    </Link>
  )
}

// ============================================================================
// LeaderboardList
// ============================================================================

interface LeaderboardListProps {
  /** Combined pod ratings, ranked */
  entries: LeaderboardEntry[]
  /** Per-format rankings; when given, tabs switch between overall and each format */
  formats?: LeaderboardFormat[]
  /** The viewer's username, to mark their row */
  viewerUsername?: string | null
  /** Show at most this many rows */
  limit?: number
  emptyMessage?: string
  emptySubMessage?: string
}

/**
 * A pod's leaderboard. Leads with the overall rating (the games-weighted
 * average of a player's format ratings in the pod) and can switch to one
 * format. Guests are ranked like everyone else.
 */
export function LeaderboardList({
  entries,
  formats = [],
  viewerUsername = null,
  limit,
  emptyMessage = 'No players ranked yet',
  emptySubMessage = 'Log a game to start the leaderboard.',
}: LeaderboardListProps) {
  const [selected, setSelected] = useState<string>(COMBINED)

  const showTabs = formats.length > 0
  const current =
    selected === COMBINED ? null : (formats.find((f) => f.slug === selected) ?? null)
  const list = current ? current.entries : entries
  const displayEntries = limit ? list.slice(0, limit) : list

  const tabs = [
    { value: COMBINED, label: 'Overall' },
    ...formats.map((f) => ({ value: f.slug, label: FORMAT_TAB_LABELS[f.slug] ?? f.name })),
  ]

  return (
    <div className="overflow-hidden">
      {showTabs && (
        <div className="border-b border-card-border px-3 py-3">
          <div
            role="tablist"
            aria-label="Leaderboard format"
            className="flex max-w-full gap-0.5 overflow-x-auto rounded-lg border border-card-border bg-bg-raised p-[3px] sm:inline-flex"
          >
            {tabs.map((tab) => (
              <button
                key={tab.value}
                type="button"
                role="tab"
                aria-selected={selected === tab.value}
                onClick={() => setSelected(tab.value)}
                className={cn(
                  'flex-1 whitespace-nowrap rounded-md px-3 py-1.5 text-sm transition-colors sm:flex-none sm:px-6',
                  selected === tab.value
                    ? 'bg-card-raised font-semibold text-text-1 shadow-sm'
                    : 'text-text-2 hover:text-text-1'
                )}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>
      )}

      {displayEntries.length === 0 ? (
        <div className="px-4 py-8 text-center">
          <p className="text-sm text-text-2">
            {current ? `No players ranked in ${current.name}` : emptyMessage}
          </p>
          {emptySubMessage && <p className="mt-1 text-xs text-text-3">{emptySubMessage}</p>}
        </div>
      ) : (
        <div className="divide-y divide-card-border">
          {displayEntries.map((entry) => (
            <LeaderboardRow
              key={`${entry.id}-${entry.formatSlug ?? COMBINED}`}
              entry={entry}
              isYou={!!viewerUsername && entry.username === viewerUsername}
            />
          ))}
        </div>
      )}
    </div>
  )
}
