'use client'

import * as React from 'react'
import Link from 'next/link'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { FormatBadge, ConfirmationStatus, Select } from '@/components/ui'
import { formatRelativeTime } from '@/lib/utils'
import { confirmMatch } from '@/app/actions/match'
import { PLACEHOLDER_DECK_NAME } from '@/types/deck'
import { NewDeckSheet } from '@/components/deck/new-deck-sheet'
import { Plus } from 'lucide-react'
import type { PendingConfirmation } from '@/types'

type PendingConfirmationCardProps = {
  confirmation: PendingConfirmation
  userDecks?: Array<{ id: string; deckName: string | null; commanderName: string }>
}

/**
 * Displays a pending match confirmation with actions to view/confirm.
 * Used on the personal dashboard.
 */
export function PendingConfirmationCard({ confirmation, userDecks = [] }: PendingConfirmationCardProps) {
  const { match, participantId } = confirmation
  const [isConfirming, setIsConfirming] = React.useState(false)
  const [showDeckSelect, setShowDeckSelect] = React.useState(false)
  const [selectedDeck, setSelectedDeck] = React.useState<string>('')
  const [error, setError] = React.useState<string | null>(null)
  const [result, setResult] = React.useState<{ delta: number | null } | null>(null)

  const [createdDecks, setCreatedDecks] = React.useState<typeof userDecks>([])
  const [newDeckOpen, setNewDeckOpen] = React.useState(false)

  // The Unknown Deck placeholder isn't offered as a deck to pick.
  const selectableDecks = React.useMemo(
    () => [...userDecks, ...createdDecks].filter((d) => d.deckName !== PLACEHOLDER_DECK_NAME),
    [userDecks, createdDecks]
  )

  const confirmationStatus = match.isFullyConfirmed 
    ? 'confirmed' 
    : match.confirmedCount > 0 
      ? 'pending' 
      : 'unconfirmed'

  const handleConfirm = async (deckId?: string) => {
    setIsConfirming(true)
    setError(null)

    const response = await confirmMatch(participantId, deckId)

    if (response.success) {
      setResult(response.data)
    } else {
      setError(response.error)
    }

    setIsConfirming(false)
    setShowDeckSelect(false)
  }

  const onConfirmClick = () => {
    // A game confirms with the deck you played: pick or make one when none is set.
    if (!confirmation.hasDeckAssigned) {
      setShowDeckSelect(true)
      return
    }
    handleConfirm()
  }

  // Show result state
  if (result) {
    return (
      <Card className="border-win/30 bg-win/5">
        <CardContent className="p-4">
          <div className="flex items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-full bg-win/20 flex items-center justify-center">
                <span className="text-win text-lg">✓</span>
              </div>
              <div>
                <p className="text-sm font-medium text-text-1">Game confirmed</p>
                {result.delta !== null && (
                  <p className="text-sm text-text-2">
                    Rating change: {result.delta >= 0 ? '+' : ''}{result.delta}
                  </p>
                )}
              </div>
            </div>
            <Link href={`/match/${match.id}`}>
              <Button size="sm" variant="secondary">View game</Button>
            </Link>
          </div>
        </CardContent>
      </Card>
    )
  }

  // Show deck selection
  if (showDeckSelect) {
    return (
      <Card className="border-accent/30 bg-accent/5">
        <CardContent className="p-4 space-y-3">
          <p className="text-sm font-medium text-text-1">Which deck did you play?</p>
          {selectableDecks.length > 0 && (
            <Select
              value={selectedDeck}
              onChange={(value) => setSelectedDeck(value)}
              placeholder="Choose a deck..."
              options={selectableDecks.map((deck) => ({
                value: deck.id,
                label: `${deck.commanderName}${deck.deckName ? ` (${deck.deckName})` : ''}`,
              }))}
            />
          )}
          <button
            type="button"
            onClick={() => setNewDeckOpen(true)}
            className="text-accent hover:text-accent-fill flex items-center gap-1.5 text-sm font-semibold"
          >
            <Plus className="h-4 w-4" />
            New deck
          </button>
          <NewDeckSheet
            open={newDeckOpen}
            onOpenChange={setNewDeckOpen}
            onCreated={(created) => {
              setCreatedDecks((prev) => [...prev, created])
              setSelectedDeck(created.id)
            }}
          />
          <div className="flex gap-2 justify-end">
            <Button size="sm" variant="secondary" onClick={() => setShowDeckSelect(false)}>
              Cancel
            </Button>
            <Button size="sm" onClick={() => handleConfirm(selectedDeck)} disabled={isConfirming || !selectedDeck}>
              {isConfirming ? 'Confirming...' : 'Confirm'}
            </Button>
          </div>
        </CardContent>
      </Card>
    )
  }

  return (
    <Card className="border-warning/30 bg-warning/5">
      <CardContent className="p-4">
        {error && (
          <div className="mb-3 p-2 rounded bg-loss/10 text-loss text-sm">
            {error}
          </div>
        )}
        <div className="flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            {/* Match info */}
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <FormatBadge format={match.formatSlug} />
                <span className="text-text-2 text-sm">{match.participantCount} players</span>
              </div>
              <p className="text-text-2 text-sm mt-1">
                {formatRelativeTime(match.playedAt)}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            {/* Confirmation status */}
            <div className="flex items-center gap-1.5 text-sm text-text-2">
              <ConfirmationStatus status={confirmationStatus} />
              <span>{match.confirmedCount}/{match.participantCount}</span>
            </div>

            {/* Actions */}
            <div className="flex gap-2">
              <Link href={`/match/${match.id}`}>
                <Button size="sm" variant="secondary">
                  View
                </Button>
              </Link>
              <Button size="sm" onClick={onConfirmClick} disabled={isConfirming}>
                {isConfirming ? 'Confirming...' : 'Confirm'}
              </Button>
            </div>
          </div>
        </div>
      </CardContent>
    </Card>
  )
}
