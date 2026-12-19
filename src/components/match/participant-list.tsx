"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Avatar } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { BracketBadge, RatingDelta } from "@/components/ui";
import { UpdateDeckModal } from "@/components/match/update-deck-modal";
import { PLACEHOLDER_DECK_NAME } from "@/types/deck";
import type { Bracket, DeckSummary, RatingDelta as RatingDeltaType } from "@/types";

function isBracket(value: number): value is Bracket {
  return value === 1 || value === 2 || value === 3 || value === 4;
}

type ParticipantInfo = {
  id: string;
  name: string;
  username: string | null;
  avatarUrl: string | null;
  userId: string | null;
  isWinner: boolean;
  isConfirmed: boolean;
  ratingDelta: RatingDeltaType | null;
  deck: {
    id: string;
    commanderName: string | null;
    deckName: string | null;
    bracket: number;
  } | null;
  /** Commander the logger picked for a guest slot (guests have no deck) */
  guestCommanderName?: string | null;
};

interface ParticipantListProps {
  participants: ParticipantInfo[];
  currentUserId: string | null;
  userDecks: DeckSummary[];
  matchCreatorId: string;
  matchCreatorUsername: string;
  /** Show who confirmed; only pods that ask for confirmation need it */
  showConfirmation?: boolean;
}

/**
 * Client component for the match participant list with the update deck action.
 * Shows "Update Deck" on the signed-in user's own slot. Guests are claimed
 * from their pod's members page (one invite link per pod player), not here.
 */
export function ParticipantList({
  participants,
  currentUserId,
  userDecks,
  showConfirmation = true,
}: ParticipantListProps) {
  const router = useRouter();
  
  // Update deck modal state
  const [selectedParticipantId, setSelectedParticipantId] = React.useState<string | null>(null);
  const [selectedDeckId, setSelectedDeckId] = React.useState<string | null>(null);
  const [selectedIsConfirmed, setSelectedIsConfirmed] = React.useState<boolean>(false);
  
  const handleOpenModal = (participantId: string, deckId: string | null, isConfirmed: boolean) => {
    setSelectedParticipantId(participantId);
    setSelectedDeckId(deckId);
    setSelectedIsConfirmed(isConfirmed);
  };

  const handleCloseModal = () => {
    setSelectedParticipantId(null);
    setSelectedDeckId(null);
    setSelectedIsConfirmed(false);
    router.refresh();
  };

  return (
    <>
      <div className="space-y-3" role="list" aria-label="Participants">
        {participants.map((participant) => {
          const isOwnSlot = currentUserId && participant.userId === currentUserId;
          const canUpdateDeck = isOwnSlot;
          const hasPlaceholderDeck = participant.deck && 
            (participant.deck.deckName === PLACEHOLDER_DECK_NAME || 
             !participant.deck.deckName);
          
          const isGuestSlot = participant.userId === null;
          const profileHref =
            participant.userId && participant.username
              ? `/player/${encodeURIComponent(participant.username)}`
              : null;

          return (
            <div
              key={participant.id}
              role="listitem"
              className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 sm:gap-4 py-3 border-b border-card-border last:border-0"
            >
              {/* Profile info */}
              <div className="flex items-center gap-3">
                {profileHref ? (
                  <Link href={profileHref} className="shrink-0" aria-hidden tabIndex={-1}>
                    <Avatar
                      src={participant.avatarUrl}
                      alt={participant.name}
                      fallback={participant.name}
                      size="lg"
                      className="h-10! w-10! sm:h-12! sm:w-12! shrink-0"
                    />
                  </Link>
                ) : (
                  <Avatar
                    src={participant.avatarUrl}
                    alt={participant.name}
                    fallback={participant.name}
                    size="lg"
                    className="h-10! w-10! sm:h-12! sm:w-12! shrink-0"
                  />
                )}
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    {profileHref ? (
                      <Link
                        href={profileHref}
                        className="font-bold text-text-1 truncate hover:text-accent transition-colors"
                      >
                        {participant.name}
                      </Link>
                    ) : (
                      <p className="font-bold text-text-1 truncate">{participant.name}</p>
                    )}
                    {isGuestSlot && (
                      <span className="shrink-0 rounded-[5px] border border-card-border px-1.5 text-[11px] leading-4 text-text-2">
                        Guest
                      </span>
                    )}
                  </div>
                  {!participant.deck && !participant.guestCommanderName && (
                    <p className="text-sm text-text-3">No commander logged</p>
                  )}
                  {!participant.deck && participant.guestCommanderName && (
                    <p className="text-sm text-text-2 truncate">
                      {participant.guestCommanderName}
                    </p>
                  )}
                  {participant.deck && (
                    <div className="flex items-center gap-2 min-w-0">
                      <p className="text-sm text-text-2 truncate">
                        {participant.deck.commanderName || "No commander picked"}
                        {hasPlaceholderDeck && canUpdateDeck && (
                          <span className="text-accent ml-1">(placeholder)</span>
                        )}
                      </p>
                      {participant.deck.deckName !== PLACEHOLDER_DECK_NAME &&
                        isBracket(participant.deck.bracket) && (
                        <BracketBadge bracket={participant.deck.bracket} className="shrink-0" />
                      )}
                    </div>
                  )}
                </div>
              </div>

              {/* Badges and actions - stacks below on mobile */}
              <div className="flex items-center gap-2 pl-[52px] sm:pl-0 flex-wrap">
                {/* Pod rating change, once the seat has been rated */}
                {participant.ratingDelta && (
                  <div className="order-last ml-auto w-20 text-right sm:ml-2">
                    <p className="font-display text-xl font-bold leading-none tabular-nums text-text-1">
                      {participant.ratingDelta.after.toLocaleString()}
                    </p>
                    <RatingDelta
                      delta={participant.ratingDelta.delta}
                      size="sm"
                      className="mt-1 font-data text-sm font-semibold"
                    />
                  </div>
                )}

                {/* Update deck button for user's own slot */}
                {canUpdateDeck && (
                  <Button
                    size="sm"
                    variant={participant.isConfirmed || !showConfirmation ? "outline" : "primary"}
                    onClick={() => handleOpenModal(
                      participant.id,
                      participant.deck?.id ?? null,
                      participant.isConfirmed
                    )}
                  >
                    {participant.isConfirmed ? "Update deck" : "Update deck and confirm"}
                  </Button>
                )}
                
                {participant.isWinner && (
                  <span className="rounded-lg border border-win/60 bg-win/15 px-2.5 py-1 text-sm font-semibold text-win">
                    Won
                  </span>
                )}
                {showConfirmation && !isGuestSlot && (
                  <Badge variant="outline" className={participant.isConfirmed ? "text-text-2" : "text-gold border-gold-ring"}>
                    {participant.isConfirmed ? "Confirmed" : "Waiting"}
                  </Badge>
                )}
              </div>
            </div>
          );
        })}
      </div>

      {/* Update Deck Modal */}
      <UpdateDeckModal
        isOpen={selectedParticipantId !== null}
        onClose={handleCloseModal}
        participantId={selectedParticipantId ?? ""}
        currentDeckId={selectedDeckId}
        decks={userDecks}
        isConfirmed={selectedIsConfirmed}
      />

    </>
  );
}
