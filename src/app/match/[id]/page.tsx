import { notFound } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { getMatchById } from '@/lib/services'
import { getActiveDecks } from '@/lib/supabase'
import Link from 'next/link'
import { Card, CardContent } from '@/components/ui/card'
import { CommanderArt } from '@/components/ui/commander-art'
import { FORMAT_SHORT, MetaBadge } from '@/components/match/match-preview-card'
import { cn } from '@/lib/utils'
import { BRACKET_NAMES } from '@/types'
import type { Bracket } from '@/types'
import { AddToCollectionButton } from '@/components/match/add-to-collection-button'
import { ParticipantList } from '@/components/match/participant-list'
import type { MatchCardData, DeckSummary } from '@/types'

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

  return (
    <main className="max-w-4xl md:mx-auto w-full px-4 py-8 flex flex-col gap-5">
      {/* Commander art strip, winner first and outlined */}
      <div
        className="grid gap-2"
        style={{ gridTemplateColumns: `repeat(${Math.min(strip.length, 6)}, minmax(0, 10rem))` }}
      >
        {strip.map((p) => {
          const commander = p.deck?.commanderName ?? p.guestCommanderName ?? null
          return (
            <div
              key={p.id}
              className={cn(
                'rounded-lg',
                p.isWinner ? 'ring-2 ring-win' : user && p.userId === user.id ? 'ring-2 ring-accent-fill' : 'ring-1 ring-card-border',
              )}
            >
              <CommanderArt commanderName={commander} fallbackName={p.name} className="h-44 rounded-lg sm:h-56">
                <p className="truncate text-sm font-semibold text-white drop-shadow">{p.name}</p>
              </CommanderArt>
            </div>
          )
        })}
      </div>

      {/* Winner headline and the game's facts as badges */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0">
          <p className="text-sm font-semibold text-win">{winners.length > 1 ? 'Winners' : 'Winner'}</p>
          <h1 className="font-display text-2xl font-bold text-text-1 sm:text-3xl">
            {winners.map((w) => w.name).join(', ') || 'No winner logged'}
          </h1>
          {winners.length === 1 && (
            <p className="text-text-2">
              {winners[0].deck?.commanderName ?? winners[0].guestCommanderName ?? ''}
            </p>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-1.5 sm:max-w-[55%] sm:justify-end">
          {pod && !pod.is_personal && (
            <Link href={`/collections/${pod.id}`}>
              <MetaBadge className="hover:border-card-border-hi hover:text-text-1">{pod.name}</MetaBadge>
            </Link>
          )}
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
            participants={match.participants.map((p) => ({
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
