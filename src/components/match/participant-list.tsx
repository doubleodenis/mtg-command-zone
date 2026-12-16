"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Avatar } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { BracketBadge, RatingDelta } from "@/components/ui";
import { UpdateDeckModal } from "@/components/match/update-deck-modal";
import { PostClaimModal } from "@/components/match/post-claim-modal";
import { requestSlotClaim } from "@/app/actions/match";
import { PLACEHOLDER_DECK_NAME } from "@/types/deck";
import type { Bracket, ClaimStatus, DeckSummary, RatingDelta as RatingDeltaType } from "@/types";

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
  /** Claim state of a guest slot; 'pending' while the logger reviews a request */
  claimStatus?: ClaimStatus;
};

interface ParticipantListProps {
  participants: ParticipantInfo[];
  currentUserId: string | null;
  userDecks: DeckSummary[];
  matchCreatorId: string;
  matchCreatorUsername: string;
  /** Whether ratings have already been applied to this match */
  ratingsApplied?: boolean;
}

/**
 * Client component for match participant list with update deck and claim functionality.
 * Shows "Update Deck" button for user's own unconfirmed slots with placeholder decks.
 * Shows "Claim This Slot" on unclaimed guest slots; it sends a claim request
 * that the match logger approves (it no longer attaches the account at once).
 */
export function ParticipantList({
  participants,
  currentUserId,
  userDecks,
  ratingsApplied = false,
}: ParticipantListProps) {
  const router = useRouter();
  
  // Update deck modal state
  const [selectedParticipantId, setSelectedParticipantId] = React.useState<string | null>(null);
  const [selectedDeckId, setSelectedDeckId] = React.useState<string | null>(null);
  const [selectedIsConfirmed, setSelectedIsConfirmed] = React.useState<boolean>(false);
  
  // Claim state
  const [claimingSlotId, setClaimingSlotId] = React.useState<string | null>(null);
  const [claimError, setClaimError] = React.useState<string | null>(null);
  
  // Post-claim modal state
  const [showPostClaimModal, setShowPostClaimModal] = React.useState(false);
  const [claimResult, setClaimResult] = React.useState<{
    matchCreatorId: string;
    matchCreatorUsername: string;
    isAlreadyFriend: boolean;
    hasPendingFriendRequest: boolean;
    collections: Array<{ id: string; name: string; isMember: boolean; hasPendingRequest: boolean }>;
  } | null>(null);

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

  const handleClaimSlot = async (participantId: string) => {
    setClaimingSlotId(participantId);
    setClaimError(null);

    const result = await requestSlotClaim(participantId);

    if (!result.success) {
      setClaimError(result.error);
      setClaimingSlotId(null);
      return;
    }

    // Show post-claim modal
    setClaimResult({
      matchCreatorId: result.data.matchCreatorId,
      matchCreatorUsername: result.data.matchCreatorUsername,
      isAlreadyFriend: result.data.isAlreadyFriend,
      hasPendingFriendRequest: result.data.hasPendingFriendRequest,
      collections: result.data.collections,
    });
    setShowPostClaimModal(true);
    setClaimingSlotId(null);
    router.refresh();
  };

  const handleClosePostClaimModal = () => {
    setShowPostClaimModal(false);
    setClaimResult(null);
  };

  // Check if current user is already a participant
  const isAlreadyParticipant = currentUserId && participants.some(p => p.userId === currentUserId);

  return (
    <>
      {/* Claim error message */}
      {claimError && (
        <div className="mb-4 rounded-md bg-danger-dim border border-danger-ring p-3 text-sm text-danger">
          {claimError}
        </div>
      )}

      <div className="space-y-3" role="list" aria-label="Participants">
        {participants.map((participant, index) => {
          const isOwnSlot = currentUserId && participant.userId === currentUserId;
          const canUpdateDeck = isOwnSlot;
          const hasPlaceholderDeck = participant.deck && 
            (participant.deck.deckName === PLACEHOLDER_DECK_NAME || 
             !participant.deck.deckName);
          
          // Can request a claim if: logged in, slot is an unclaimed guest
          // (userId is null, no request waiting), and user isn't already in the match
          const isUnclaimedSlot = participant.userId === null;
          const hasPendingClaim = isUnclaimedSlot && participant.claimStatus === "pending";
          const canClaim =
            currentUserId && isUnclaimedSlot && !hasPendingClaim && !isAlreadyParticipant;
          const profileHref =
            participant.userId && participant.username
              ? `/player/${encodeURIComponent(participant.username)}`
              : null;

          return (
            <div
              key={participant.id}
              role="listitem"
              className={`flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 sm:gap-4 py-3 border-b border-card-border last:border-0 ${
                isUnclaimedSlot ? "bg-accent-dim/20 -mx-4 px-4 rounded-lg" : ""
              }`}
            >
              {/* Profile info */}
              <div className="flex items-center gap-3">
                <span className="text-sm text-text-3 w-6 shrink-0">#{index + 1}</span>
                {profileHref ? (
                  <Link href={profileHref} className="shrink-0" aria-hidden tabIndex={-1}>
                    <Avatar
                      src={participant.avatarUrl}
                      alt={participant.name}
                      fallback={participant.name}
                      size="lg"
                      className="h-10! w-10! sm:h-14! sm:w-14! shrink-0"
                    />
                  </Link>
                ) : (
                  <Avatar
                    src={participant.avatarUrl}
                    alt={participant.name}
                    fallback={participant.name}
                    size="lg"
                    className="h-10! w-10! sm:h-14! sm:w-14! shrink-0"
                  />
                )}
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    {profileHref ? (
                      <Link
                        href={profileHref}
                        className="font-medium text-text-1 truncate hover:text-accent transition-colors"
                      >
                        {participant.name}
                      </Link>
                    ) : (
                      <p className="font-medium text-text-1 truncate">{participant.name}</p>
                    )}
                    {isUnclaimedSlot && (
                      <Badge variant="outline" className="text-accent border-accent/30 text-xs">
                        Open Slot
                      </Badge>
                    )}
                  </div>
                  {!participant.deck && participant.guestCommanderName && (
                    <p className="text-sm text-text-3 truncate">
                      {participant.guestCommanderName}
                    </p>
                  )}
                  {participant.deck && (
                    <div className="flex items-center gap-2 min-w-0">
                      <p className="text-sm text-text-3 truncate">
                        {participant.deck.commanderName || "Unknown Commander"}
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
              <div className="flex items-center gap-2 pl-9 sm:pl-0 flex-wrap">
                {/* Rating delta for confirmed participants or preview for pending */}
                {participant.ratingDelta && (
                  <RatingDelta 
                    delta={participant.ratingDelta.delta} 
                    size="md"
                    isPreview={participant.ratingDelta.isPreview}
                  />
                )}

                {hasPendingClaim && (
                  <Badge variant="outline" className="text-text-3">
                    Claim pending
                  </Badge>
                )}

                {/* Claim button for unclaimed slots */}
                {canClaim && (
                  <Button
                    size="sm"
                    variant="primary"
                    onClick={() => handleClaimSlot(participant.id)}
                    disabled={claimingSlotId === participant.id}
                  >
                    {claimingSlotId === participant.id ? "Claiming..." : "Claim This Slot"}
                  </Button>
                )}

                {/* Update deck button for user's own slot */}
                {canUpdateDeck && (
                  <Button
                    size="sm"
                    variant={participant.isConfirmed ? "outline" : "primary"}
                    onClick={() => handleOpenModal(
                      participant.id,
                      participant.deck?.id ?? null,
                      participant.isConfirmed
                    )}
                  >
                    {participant.isConfirmed ? "Update Deck" : "Update Deck & Confirm"}
                  </Button>
                )}
                
                {participant.isWinner && (
                  <Badge variant="win">Winner</Badge>
                )}
                {!isUnclaimedSlot && participant.isConfirmed && (
                  <Badge variant="outline" className="text-text-3">
                    Confirmed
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
        ratingsApplied={ratingsApplied}
      />

      {/* Post-Claim Modal */}
      {claimResult && currentUserId && (
        <PostClaimModal
          isOpen={showPostClaimModal}
          onClose={handleClosePostClaimModal}
          matchCreatorId={claimResult.matchCreatorId}
          matchCreatorUsername={claimResult.matchCreatorUsername}
          isAlreadyFriend={claimResult.isAlreadyFriend}
          hasPendingFriendRequest={claimResult.hasPendingFriendRequest}
          collections={claimResult.collections}
          currentUserId={currentUserId}
        />
      )}
    </>
  );
}
