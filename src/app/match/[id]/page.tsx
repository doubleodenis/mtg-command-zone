import { notFound } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { getMatchById } from '@/lib/services'
import { getActiveDecks } from '@/lib/supabase'
import Link from 'next/link'
import { Users } from 'lucide-react'
import { ColorIdentity, RatingDelta } from '@/components/ui'
import { Card, CardContent } from '@/components/ui/card'
import { CommanderArt } from '@/components/ui/commander-art'
import { FORMAT_SHORT, MetaBadge, TeamBox, groupTeams, orderParticipants } from '@/components/match/match-preview-card'
import { cn } from '@/lib/utils'
import { BRACKET_NAMES } from '@/types'
import { getTeamSize } from '@/types/format'
import type { Bracket } from '@/types'
import { AddToCollectionButton } from '@/components/match/add-to-collection-button'
import { PentagramTable } from '@/components/match/pentagram-table'
import { ParticipantList } from '@/components/match/participant-list'
import type { MatchCardData, DeckSummary, ParticipantDisplayInfo } from '@/types'

// Force dynamic rendering
export const dynamic = 'force-dynamic'

function getAverageBracket(match: MatchCardData): number | null {
  const brackets: number[] = []
  for (const p of match.participants) {
    if (p.deck?.bracket != null) brackets.push(p.deck.bracket)
  }
  if (brackets.length === 0) return null
  return Math.round(brackets.reduce((a, b) => a + b, 0) / brackets.length)
}

function isBracket(n: number): n is Bracket {
  return n >= 1 && n <= 4
}

/** A seat's commander art with its player, and their rating and change under it */
function SeatTile({
  participant: p,
  isYou,
  artClassName = 'h-40 sm:h-64',
}: {
  participant: ParticipantDisplayInfo
  isYou: boolean
  artClassName?: string
}) {
  const commander = p.deck?.commanderName ?? p.guestCommanderName ?? null
  const colors = p.deck?.colorIdentity ?? []
  return (
    <div className="min-w-0 space-y-1.5">
      <div
        className={cn(
          'relative rounded-lg',
          p.isWinner ? 'ring-2 ring-win' : isYou ? 'ring-2 ring-accent-fill' : 'ring-1 ring-card-border',
        )}
      >
        <CommanderArt commanderName={commander} fallbackName={p.name} className={cn('rounded-lg', artClassName)}>
          {colors.length > 0 && <ColorIdentity colors={colors} size="sm" className="mb-0.5" />}
          <p className="truncate text-sm font-semibold text-white drop-shadow">{p.name}</p>
          <p className="truncate text-xs text-white/75">{commander ?? 'No commander logged'}</p>
        </CommanderArt>
        {(p.isWinner || isYou) && (
          <div className="absolute left-1.5 top-1.5 flex gap-1">
            {p.isWinner && (
              <span className="rounded bg-win px-1 text-[10px] font-bold leading-4 text-black">Won</span>
            )}
            {isYou && (
              <span className="rounded bg-accent-fill px-1 text-[10px] font-bold leading-4 text-white">You</span>
            )}
          </div>
        )}
      </div>
      {p.ratingDelta && (
        <div className="flex items-baseline justify-between gap-1 px-0.5">
          <span className="font-display text-sm font-semibold tabular-nums text-text-1">
            {p.ratingDelta.after.toLocaleString()}
          </span>
          <RatingDelta delta={p.ratingDelta.delta} size="sm" className="font-semibold" />
        </div>
      )}
    </div>
  )
}

type PageProps = {
  params: Promise<{ id: string }>
}

export default async function MatchDetailsPage({ params }: PageProps) {
  const { id: matchId } = await params
  
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  
  // Fetch match, user's decks, and match creator info in parallel
  const [matchResult, userDecksResult, matchCreatorResult] = await Promise.all([
    getMatchById(supabase, matchId, user?.id),
    user ? getActiveDecks(supabase, user.id) : Promise.resolve({ success: true as const, data: [] }),
    supabase.from('matches').select(`
      created_by,
      notes,
      creator:profiles!matches_created_by_fkey (
        id,
        username
      ),
      pod:collections!matches_pod_id_fkey (
        id,
        name,
        is_personal,
        require_confirmation
      )
    `).eq('id', matchId).single(),
  ])
  
  if (!matchResult.success) {
    notFound()
  }
  
  const match = matchResult.data
  const userDecks: DeckSummary[] = userDecksResult.success 
    ? userDecksResult.data.map(d => ({
        id: d.id,
        commanderName: d.commanderName,
        partnerName: d.partnerName,
        deckName: d.deckName,
        colorIdentity: d.colorIdentity,
        bracket: d.bracket,
      }))
    : []
  
  // Extract creator info
  const creatorData = matchCreatorResult.data?.creator as { id: string; username: string } | null
  const matchCreatorId = creatorData?.id ?? matchCreatorResult.data?.created_by ?? ''
  const matchCreatorUsername = creatorData?.username ?? 'Unknown'
  
  const pod = matchCreatorResult.data?.pod as
    | { id: string; name: string; is_personal: boolean; require_confirmation: boolean }
    | null
  const notes = matchCreatorResult.data?.notes ?? null
  const askConfirmation = pod?.require_confirmation ?? false

  const avgBracket = getAverageBracket(match)
  const winners = match.participants.filter((p) => p.isWinner)
  const registered = match.participants.filter((p) => p.isRegistered)
  const confirmedCount = registered.filter((p) => p.isConfirmed).length
  const strip = [...match.participants].sort(
    (a, b) => Number(b.isWinner) - Number(a.isWinner),
  )
  // Pentagram shows who sits where, since that decides who your enemies are
  const pentagramSeats = match.formatSlug === 'pentagram' && match.participants.length === 5
    ? orderParticipants(match)
    : null
  const yourSeat = pentagramSeats && user ? pentagramSeats.findIndex((p) => p.userId === user.id) : -1
  // Games with teams of two or more keep each team together, the winners first
  const teams = (getTeamSize(match.formatSlug) ?? 1) > 1
    ? (groupTeams(strip, null)?.sort(
        (a, b) => Number(b.players.some((p) => p.isWinner)) - Number(a.players.some((p) => p.isWinner)) || a.key.localeCompare(b.key),
      ) ?? null)
    : null

  return (
    <main className="max-w-4xl md:mx-auto w-full px-4 py-8 flex flex-col gap-5">
      {/* The pod leads the page, and links back to it */}
      {pod && !pod.is_personal && (
        <Link
          href={`/collections/${pod.id}`}
          className="inline-flex w-fit items-center gap-2 font-display text-lg font-bold text-accent transition-colors hover:text-accent-fill"
        >
          <Users className="h-5 w-5" />
          {pod.name}
        </Link>
      )}

      {/* Commander strip, winners first: tags, pips, name and commander on the
          art, each player's rating and change under it */}
      {pentagramSeats ? (
        <PentagramTable
          focusSeat={yourSeat === -1 ? null : yourSeat}
          className="max-w-xl"
        >
          {pentagramSeats.map((p) => (
            <SeatTile key={p.id} participant={p} isYou={Boolean(user && p.userId === user.id)} artClassName="aspect-[5/6]" />
          ))}
        </PentagramTable>
      ) : teams ? (
        <div className={cn('grid gap-2 sm:gap-3', teams.length === 3 ? 'sm:grid-cols-3' : 'sm:grid-cols-2')}>
          {teams.map((team) => (
            <TeamBox key={team.key} size={team.players.length} isWinner={team.players.some((p) => p.isWinner)}>
              {team.players.map((p) => (
                <SeatTile key={p.id} participant={p} isYou={Boolean(user && p.userId === user.id)} />
              ))}
            </TeamBox>
          ))}
        </div>
      ) : (
        <div
          className="grid grid-cols-[repeat(var(--cols-phone),minmax(0,1fr))] gap-2 sm:grid-cols-[repeat(var(--cols),minmax(0,1fr))] sm:gap-3"
          style={{ '--cols': Math.min(strip.length, 6), '--cols-phone': strip.length === 4 ? 2 : Math.min(strip.length, 3) } as React.CSSProperties}
        >
          {strip.map((p) => (
            <SeatTile key={p.id} participant={p} isYou={Boolean(user && p.userId === user.id)} />
          ))}
        </div>
      )}

      {/* Winner headline and the game's facts as badges */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div className="min-w-0">
          <p className="text-sm font-semibold text-win">{winners.length > 1 ? 'Winners' : 'Winner'}</p>
          <h1 className="font-display text-2xl font-bold text-text-1 sm:text-3xl">
            {winners.map((w) => w.name).join(', ') || 'No winner logged'}
          </h1>
        </div>
        <div className="flex flex-wrap items-center gap-1.5 sm:max-w-[55%] sm:justify-end">
          <MetaBadge>{FORMAT_SHORT[match.formatSlug] ?? match.formatName}</MetaBadge>
          <MetaBadge>{match.participantCount}P</MetaBadge>
          {avgBracket !== null && isBracket(avgBracket) && <MetaBadge>{BRACKET_NAMES[avgBracket]}</MetaBadge>}
          <MetaBadge>
            {new Date(match.playedAt).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })}
          </MetaBadge>
          {user && <AddToCollectionButton matchId={matchId} />}
        </div>
      </div>

      {/* Players with their rating change */}
      <Card>
        <CardContent className="py-1">
          <ParticipantList
            participants={orderParticipants(match).map((p) => ({
              id: p.id,
              name: p.name,
              username: p.username,
              avatarUrl: p.avatarUrl,
              userId: p.userId,
              isWinner: p.isWinner,
              isConfirmed: p.isConfirmed,
              ratingDelta: p.ratingDelta,
              deck: p.deck ? {
                id: p.deck.id,
                commanderName: p.deck.commanderName,
                deckName: p.deck.deckName,
                bracket: p.deck.bracket,
                colorIdentity: p.deck.colorIdentity,
              } : null,
              guestCommanderName: p.guestCommanderName,
            }))}
            currentUserId={user?.id ?? null}
            userDecks={userDecks}
            matchCreatorId={matchCreatorId}
            matchCreatorUsername={matchCreatorUsername}
            showConfirmation={askConfirmation}
          />
        </CardContent>
      </Card>

      {askConfirmation && registered.length > 1 && (
        <p className="text-sm text-text-3">
          <span className="font-data text-text-2">{confirmedCount}/{registered.length}</span> players with accounts confirmed
        </p>
      )}

      {notes && (
        <section className="space-y-2">
          <h2 className="text-label text-text-2">Note</h2>
          <p className="whitespace-pre-wrap text-text-1">{notes}</p>
        </section>
      )}
    </main>
  )
}
