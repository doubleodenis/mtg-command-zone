"use client";

import * as React from "react";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { ColorIdentity } from "@/components/ui/mana-pip";
import { BracketIndicator } from "@/components/ui/bracket-indicator";
import { updateMatchParticipantDeck, confirmMatch } from "@/app/actions/match";
import { NewDeckSheet } from "@/components/deck/new-deck-sheet";
import { Plus } from "lucide-react";
import type { DeckSummary } from "@/types";
import { PLACEHOLDER_DECK_NAME } from "@/types/deck";
import type { ManaColor } from "@/app/_design-system";

interface UpdateDeckModalProps {
  isOpen: boolean;
  onClose: () => void;
  participantId: string;
  currentDeckId: string | null;
  decks: DeckSummary[];
  isConfirmed: boolean;
  /** Whether ratings have already been applied to this match */
}

/**
 * Modal for updating a participant's deck retroactively.
 * Shows the user's decks and allows selection.
 */
export function UpdateDeckModal({
  isOpen,
  onClose,
  participantId,
  currentDeckId,
  decks,
  isConfirmed,
}: UpdateDeckModalProps) {
  // Spec F4: the Unknown Deck placeholder is never a deck you can pick or
  // confirm with, and is never preselected.
  // Decks made from this modal, so a player who hasn't added the deck they
  // played can make it here and confirm with it.
  const [createdDecks, setCreatedDecks] = React.useState<DeckSummary[]>([]);
  const [newDeckOpen, setNewDeckOpen] = React.useState(false);
  const selectableDecks = React.useMemo(
    () => [...decks, ...createdDecks].filter((d) => d.deckName !== PLACEHOLDER_DECK_NAME),
    [decks, createdDecks]
  );
  const initialDeckId = selectableDecks.some((d) => d.id === currentDeckId) ? currentDeckId : null;

  const [selectedDeckId, setSelectedDeckId] = React.useState<string | null>(initialDeckId);
  const [isSubmitting, setIsSubmitting] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  // Reset state when modal opens
  React.useEffect(() => {
    if (isOpen) {
      setSelectedDeckId(initialDeckId);
      setError(null);
    }
  }, [isOpen, initialDeckId]);

  const handleSubmit = async () => {
    if (!selectedDeckId) {
      setError("Please select a deck");
      return;
    }

    // If already confirmed and deck hasn't changed, just close
    if (isConfirmed && selectedDeckId === currentDeckId) {
      onClose();
      return;
    }

    setIsSubmitting(true);
    setError(null);

    // If not confirmed, use confirmMatch which also updates deck
    // If already confirmed, just update the deck
    if (!isConfirmed) {
      const result = await confirmMatch(participantId, selectedDeckId);
      setIsSubmitting(false);
      if (result.success) {
        onClose();
      } else {
        setError(result.error);
      }
    } else {
      const result = await updateMatchParticipantDeck(participantId, selectedDeckId);
      setIsSubmitting(false);
      if (result.success) {
        onClose();
      } else {
        setError(result.error);
      }
    }
  };

  if (!isOpen) return null;

  return (
    <>
    <div className="fixed inset-0 z-50 flex items-center justify-center">
      {/* Backdrop */}
      <div 
        className="absolute inset-0 bg-bg-overlay/80 backdrop-blur-sm"
        onClick={onClose}
      />

      {/* Modal */}
      <Card className="relative z-10 w-full max-w-md mx-4 max-h-[80vh] overflow-hidden flex flex-col">
        <CardHeader className="shrink-0">
          <h2 className="font-display text-lg font-semibold text-text-1">
            {isConfirmed ? "Update Deck" : "Update Deck & Confirm"}
          </h2>
          <p className="text-sm text-text-2">
            {isConfirmed 
              ? "Select the deck you used in this match"
              : "Select your deck and confirm your participation"
            }
          </p>
        </CardHeader>

        <CardContent className="flex-1 overflow-y-auto py-0">
          {/* Error message */}
          {error && (
            <div className="mb-4 rounded-md bg-danger-dim border border-danger-ring p-3 text-sm text-danger">
              {error}
            </div>
          )}

          {/* Deck list */}
          {selectableDecks.length > 0 ? (
            <div className="space-y-2 pb-4">
              {selectableDecks.map((deck) => (
                <button
                  key={deck.id}
                  type="button"
                  onClick={() => setSelectedDeckId(deck.id)}
                  className={cn(
                    "w-full p-3 rounded-lg border text-left transition-colors",
                    selectedDeckId === deck.id
                      ? "border-accent bg-accent-dim/50"
                      : "border-card-border hover:border-accent/50 hover:bg-surface/50"
                  )}
                >
                  <div className="flex items-center justify-between gap-4">
                    <div className="flex-1 min-w-0">
                      <p className="font-medium text-text-1 truncate">
                        {deck.deckName || deck.commanderName}
                      </p>
                      {deck.deckName && (
                        <p className="text-xs text-text-2 truncate mt-0.5">
                          {deck.commanderName}
                          {deck.partnerName && ` & ${deck.partnerName}`}
                        </p>
                      )}
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <ColorIdentity 
                        colors={deck.colorIdentity as ManaColor[]} 
                        size="sm" 
                      />
                      <BracketIndicator bracket={deck.bracket} size="sm" />
                    </div>
                  </div>
                </button>
              ))}
            </div>
          ) : (
            <div className="text-center py-6">
              <p className="text-text-2">You don&apos;t have a deck yet</p>
            </div>
          )}
          <div className="pb-4">
            <button
              type="button"
              onClick={() => setNewDeckOpen(true)}
              className="text-accent hover:bg-bg-raised flex w-full items-center gap-2 rounded-md px-2.5 py-2 text-left text-sm font-semibold"
            >
              <Plus className="h-4 w-4" />
              New deck
            </button>
          </div>
        </CardContent>

        {/* Actions */}
        <div className="shrink-0 flex items-center justify-end gap-2 p-4 border-t border-card-border">
          <Button variant="ghost" onClick={onClose} disabled={isSubmitting}>
            Cancel
          </Button>
          <Button 
            onClick={handleSubmit} 
            disabled={isSubmitting || !selectedDeckId || selectableDecks.length === 0}
          >
            {isSubmitting 
              ? (isConfirmed ? "Updating..." : "Confirming...") 
              : (isConfirmed ? "Update Deck" : "Confirm & Update")
            }
          </Button>
        </div>
      </Card>
    </div>
    <NewDeckSheet
      open={newDeckOpen}
      onOpenChange={setNewDeckOpen}
      onCreated={(created) => {
        setCreatedDecks((prev) => [...prev, created]);
        setSelectedDeckId(created.id);
      }}
    />
    </>
  );
}
