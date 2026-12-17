'use client'

import { useState } from 'react'
import Link from 'next/link'
import { Avatar, RatingDisplay } from '@/components/ui'
import { MotionList, MotionListItem } from '@/components/ui/motion'
import { cn } from '@/lib/utils'
import type { LeaderboardEntry } from '@/types'

const COMBINED = 'combined'

export type LeaderboardFormat = {
  slug: string
  name: string
  entries: LeaderboardEntry[]
}

// ============================================================================
// LeaderboardRow
// ============================================================================

interface LeaderboardRowProps {
  entry: LeaderboardEntry
  /** Class for the win rate column (lets callers hide it on small screens) */
  winRateClassName?: string
}

function LeaderboardRow({ entry, winRateClassName = 'w-32 text-right' }: LeaderboardRowProps) {
  const content = (
    <>
      {/* Rank */}
      <span
        className={cn(
          'w-6 text-center font-display font-bold',
          entry.rank === 1 && 'text-gold',
          entry.rank === 2 && 'text-text-2',
          entry.rank === 3 && 'text-[#cd7f32]', // bronze
          entry.rank > 3 && 'text-text-3'
        )}
      >
        {entry.rank}
      </span>

      <Avatar src={entry.avatarUrl} fallback={entry.displayName} size="sm" />

      <div className="flex-1 min-w-0">
        <p className="font-medium text-text-1 truncate">{entry.displayName}</p>
        <p className="text-mono-xs text-text-2">
          {entry.username ? `@${entry.username}` : 'Guest'} · {entry.matchesPlayed}{' '}
          {entry.matchesPlayed === 1 ? 'game' : 'games'}
        </p>
      </div>

      <span className={cn('text-sm font-medium text-text-2', winRateClassName)}>
        {entry.winRate}% WR
      </span>

      <RatingDisplay rating={entry.rating} animated />
    </>
  )

  const className = 'flex items-center gap-4 px-4 py-3'

  // Guests have no profile page, so their row isn't a link.
  if (!entry.username) {
    return <div className={className}>{content}</div>
  }

  return (
    <Link
      href={`/player/${entry.username}`}
      className={cn(className, 'hover:bg-bg-raised/50 transition-colors')}
    >
      {content}
    </Link>
  )
}

// ============================================================================
// LeaderboardList
// ============================================================================

interface LeaderboardListProps {
  /** Combined pod ratings, ranked */
  entries: LeaderboardEntry[]
  /** Per-format rankings; when given, tabs switch between combined and each format */
  formats?: LeaderboardFormat[]
  /** Show at most this many rows */
  limit?: number
  emptyMessage?: string
  emptySubMessage?: string
}

/**
 * A pod's leaderboard. Leads with the combined rating (the games-weighted
 * average of a player's format ratings in the pod) and can switch to one
 * format. Guests are ranked like everyone else.
 */
export function LeaderboardList({
  entries,
  formats = [],
  limit,
  emptyMessage = 'No players ranked yet',
  emptySubMessage = 'Play some matches to see the leaderboard',
}: LeaderboardListProps) {
  const [selected, setSelected] = useState<string>(COMBINED)

  const showTabs = formats.length > 0
  const current =
    selected === COMBINED ? null : (formats.find((f) => f.slug === selected) ?? null)
  const list = current ? current.entries : entries
  const displayEntries = limit ? list.slice(0, limit) : list

  const tabs = [
    { value: COMBINED, label: 'Combined' },
    ...formats.map((f) => ({ value: f.slug, label: f.name })),
  ]

  return (
    <div className="overflow-hidden">
      {showTabs && (
        <div
          role="tablist"
          aria-label="Leaderboard format"
          className="flex gap-1 px-4 py-3 border-b border-card-border overflow-x-auto"
        >
          {tabs.map((tab) => (
            <button
              key={tab.value}
              type="button"
              role="tab"
              aria-selected={selected === tab.value}
              onClick={() => setSelected(tab.value)}
              className={cn(
                'px-3 py-1.5 text-sm font-medium rounded-md transition-colors whitespace-nowrap',
                selected === tab.value
                  ? 'bg-accent text-white'
                  : 'text-text-2 hover:text-text-1 hover:bg-surface'
              )}
            >
              {tab.label}
            </button>
          ))}
        </div>
      )}

      {displayEntries.length === 0 ? (
        <div className="px-4 py-8 text-center">
          <p className="text-text-3 text-sm">
            {current ? `No players ranked in ${current.name}` : emptyMessage}
          </p>
          {emptySubMessage && <p className="text-text-3 text-xs mt-1">{emptySubMessage}</p>}
        </div>
      ) : (
        <MotionList className="divide-y divide-card-border" key={selected} fast>
          {displayEntries.map((entry) => (
            <MotionListItem key={`${entry.id}-${entry.formatSlug ?? COMBINED}`}>
              <LeaderboardRow
                entry={entry}
                winRateClassName={showTabs ? 'hidden sm:block w-20 text-right' : 'w-32 text-right'}
              />
            </MotionListItem>
          ))}
        </MotionList>
      )}
    </div>
  )
}
