'use server'

import { revalidatePath } from 'next/cache'
import { createClient } from '@/lib/supabase/server'
import {
  updateParticipantDeck,
  createMatch,
} from "@/lib/supabase/matches";
import {
  applyParticipantRating,
} from "@/lib/supabase/ratings";
import {
  addMatchToCollection,
  getCollectionById,
  isCollectionMember,
} from "@/lib/supabase/collections";
import { getOrCreatePersonalPod } from "@/lib/supabase/pod-players";
import { getFriendshipStatus } from "@/lib/supabase/profiles";
import {
  DECK_REQUIRED_MESSAGE,
  hasConfirmableDeck,
  isDeckRequiredError,
  shouldAutoConfirmParticipant,
} from "@/lib/confirmation";
import { checkRateLimit } from "@/lib/rate-limit";
import type {
  Result,
  CreateMatchPayload,
  MatchData,
  ParticipantInput,
  ApprovalStatus,
  ParticipantStatus,
  FriendshipStatus,
} from "@/types";

/**
 * Log a new match with participants.
 *
 * This action:
 * 1. Resolves the pod the match is logged in ('personal' means the
 *    reporter's personal pod, created on first use)
 * 2. Creates the match and participant records in that pod. The database
 *    links every seat to a pod player: registered players by account,
 *    guests by name (same name in the same pod = the same guest).
 * 3. Adds the match to the pod's match list (pending when the pod needs
 *    owner approval)
 * 4. Auto-confirms and rates the reporter, plus any other real participant
 *    who is already an accepted friend of the reporter (see
 *    shouldAutoConfirmParticipant / REQUIREMENTS.md §3.2). Everyone else
 *    stays pending -- they confirm themselves later (confirmMatch), or the
 *    match resolves automatically when they become friends with the
 *    reporter (see acceptFriendRequest's pending-match sweep).
 * 5. Returns the reporter's actual rating delta.
 *
 * Winner cannot be changed after match creation.
 * Deck updates are allowed but will trigger dirty-match recalculation if
 * a rating was already applied.
 */
export async function logMatch(payload: {
  formatId: string;
  playedAt?: string;
  notes?: string | null;
  matchData: MatchData;
  participants: ParticipantInput[];
  winnerIndices: number[];
  /** The pod the match is logged in, or 'personal' */
  podId: string;
}): Promise<Result<{ matchId: string; delta: number }>> {
  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return { success: false, error: "Not authenticated" };
  }

  const rateLimit = checkRateLimit(`${user.id}:logMatch`, 10, 60_000);
  if (!rateLimit.allowed) {
    return {
      success: false,
      error: "You're logging matches too quickly. Please wait a moment and try again.",
    };
  }

  // Resolve the pod and check the reporter may log matches in it.
  let podId = payload.podId;
  let approvalStatus: ApprovalStatus = "approved";
  if (!podId || podId === "personal") {
    const personal = await getOrCreatePersonalPod(supabase);
    if (!personal.success) {
      return { success: false, error: personal.error };
    }
    podId = personal.data;
  } else {
    const collectionResult = await getCollectionById(supabase, podId);
    const memberCheck = await isCollectionMember(supabase, podId, user.id);
    if (!collectionResult.success || !memberCheck.success || !memberCheck.data) {
      return { success: false, error: "You can only log matches in pods you belong to." };
    }
    const pod = collectionResult.data;
    const isOwner = pod.ownerId === user.id;
    if (pod.matchAddPermission === "owner_only" && !isOwner) {
      return {
        success: false,
        error: `Only the owner of ${pod.name} can log matches there.`,
      };
    }
    if (!isOwner && pod.matchAddPermission === "any_member_approval_required") {
      approvalStatus = "pending";
    }
  }

  const matchResult = await createMatch(supabase, user.id, {
    ...payload,
    podId,
  } as CreateMatchPayload);
  if (!matchResult.success) {
    return { success: false, error: matchResult.error };
  }

  const match = matchResult.data;

  // Add the match to its pod BEFORE applying ratings, so
  // applyParticipantRating (which reads getMatchCollections) sees it.
  const addResult = await addMatchToCollection(
    supabase,
    podId,
    match.id,
    user.id,
    approvalStatus,
  );
  if (!addResult.success) {
    await supabase.from("matches").delete().eq("id", match.id);
    return { success: false, error: `Failed to add the match to its pod: ${addResult.error}` };
  }
  revalidatePath(`/collections/${podId}`);

  // Get all real participants (not placeholders)
  const { data: participants, error: participantsError } = await supabase
    .from("match_participants")
    .select("id, user_id, deck_id")
    .eq("match_id", match.id)
    .not("user_id", "is", null);

  if (participantsError) {
    return {
      success: false,
      error: `Failed to fetch participants: ${participantsError.message}`,
    };
  }

  // Spec F4: only a participant with a real deck can be auto-confirmed.
  const deckIds = (participants ?? [])
    .map((p) => p.deck_id)
    .filter((id): id is string => id !== null);
  const deckNameById = new Map<string, string | null>();
  if (deckIds.length > 0) {
    const { data: decks } = await supabase
      .from("decks")
      .select("id, deck_name")
      .in("id", deckIds);
    for (const d of decks ?? []) {
      deckNameById.set(d.id, d.deck_name);
    }
  }

  const now = new Date().toISOString();
  let creatorDelta = 0;

  for (const participant of participants ?? []) {
    if (!participant.user_id) continue;

    const isReporter = participant.user_id === user.id;
    let friendshipStatus: FriendshipStatus | null = null;

    if (!isReporter) {
      const friendshipResult = await getFriendshipStatus(
        supabase,
        user.id,
        participant.user_id,
      );
      friendshipStatus =
        friendshipResult.success && friendshipResult.data
          ? friendshipResult.data.status
          : null;
    }

    const shouldConfirm = shouldAutoConfirmParticipant({
      reporterId: user.id,
      participantUserId: participant.user_id,
      friendshipStatus,
      deck:
        participant.deck_id && deckNameById.has(participant.deck_id)
          ? { deckName: deckNameById.get(participant.deck_id) ?? null }
          : null,
    });

    if (!shouldConfirm) continue; // stays 'pending' -- notification already fires via DB trigger

    const { data: confirmedRows, error: confirmError } = await supabase
      .from("match_participants")
      .update({
        participant_status: "confirmed" as ParticipantStatus,
        confirmed_at: now,
      })
      .eq("id", participant.id)
      .select("id");

    if (confirmError || !confirmedRows || confirmedRows.length === 0) {
      // No confirmation happened, so no rating may be applied; the
      // participant stays pending and confirms themselves later.
      console.error(
        `[RATING] logMatch: FAILED to confirm participant ${participant.id} - ${confirmError?.message ?? "update matched 0 rows"}`,
      );
      continue;
    }

    const applyResult = await applyParticipantRating(supabase, participant.id);
    if (applyResult.success) {
      if (isReporter) {
        creatorDelta = applyResult.data.delta;
      }
    } else {
      console.error(
        `[RATING] logMatch: FAILED to apply rating for participant ${participant.id} - ${applyResult.error}`,
      );
    }

    if (!isReporter) {
      // The AFTER INSERT trigger on match_participants already created a
      // match_pending_confirmation notification for this participant when
      // the row was inserted (it can't know we're about to auto-confirm
      // them milliseconds later because they're an accepted friend). Clear
      // it now so they don't see a stale "needs your confirmation"
      // notification for a match that's already fully confirmed and rated
      // on their behalf.
      await supabase
        .from("notifications")
        .delete()
        .eq("recipient_id", participant.user_id)
        .eq("type", "match_pending_confirmation")
        .eq("entity_type", "match")
        .eq("entity_id", match.id);
    }
  }

  revalidatePath("/dashboard");
  revalidatePath("/matches");
  revalidatePath(`/match/${match.id}`);

  return {
    success: true,
    data: {
      matchId: match.id,
      delta: creatorDelta,
    },
  };
}

/**
 * Confirm a participant's own match participation, applying their rating.
 *
 * Safe to call even if the participant was already auto-confirmed and
 * rated elsewhere (e.g. logMatch's friend auto-confirm, or a claim
 * approval) -- applyParticipantRating is idempotent.
 */
export async function confirmMatch(
  participantId: string,
  deckId?: string,
): Promise<Result<{ delta: number }>> {
  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return { success: false, error: "Not authenticated" };
  }

  const { data: participant, error: participantError } = await supabase
    .from("match_participants")
    .select("id, user_id, match_id, participant_status, deck_id")
    .eq("id", participantId)
    .single();

  if (participantError || !participant) {
    return { success: false, error: "Participant not found" };
  }

  if (participant.user_id !== user.id) {
    return {
      success: false,
      error: "You can only update your own participation",
    };
  }

  if (deckId && deckId !== participant.deck_id) {
    const updateResult = await updateParticipantDeck(
      supabase,
      participantId,
      deckId,
    );
    if (!updateResult.success) {
      return { success: false, error: updateResult.error };
    }
  }

  // Spec F4: a confirmation only counts with a real deck. The DB trigger
  // (migration 031) enforces it too; checking here gives a clear message.
  const { data: deckRow } = await supabase
    .from("match_participants")
    .select("deck:decks!match_participants_deck_id_fkey(deck_name)")
    .eq("id", participantId)
    .single();
  const deck = deckRow?.deck ?? null;
  if (!hasConfirmableDeck(deck ? { deckName: deck.deck_name } : null)) {
    return { success: false, error: DECK_REQUIRED_MESSAGE };
  }

  if (participant.participant_status === "pending") {
    const { data: confirmedRows, error: confirmError } = await supabase
      .from("match_participants")
      .update({
        participant_status: "confirmed" as ParticipantStatus,
        confirmed_at: new Date().toISOString(),
      })
      .eq("id", participantId)
      .select("id");

    if (confirmError || !confirmedRows || confirmedRows.length === 0) {
      // No confirmation happened, so no rating may be applied.
      console.error(
        `[RATING] confirmMatch: FAILED to confirm participant ${participantId} - ${confirmError?.message ?? "update matched 0 rows"}`,
      );
      return {
        success: false,
        error: isDeckRequiredError(confirmError)
          ? DECK_REQUIRED_MESSAGE
          : "Failed to confirm match participation",
      };
    }
  }

  const applyResult = await applyParticipantRating(supabase, participantId);

  revalidatePath("/dashboard");
  revalidatePath("/matches");
  revalidatePath(`/match/${participant.match_id}`);
  revalidatePath("/notifications");

  if (!applyResult.success) {
    console.error(
      `[RATING] confirmMatch: FAILED to apply rating for participant ${participantId} - ${applyResult.error}`,
    );
    return { success: false, error: applyResult.error };
  }

  return {
    success: true,
    data: { delta: applyResult.data.delta },
  };
}

/**
 * Edit match details.
 *
 * Allowed edits:
 * - notes: Always editable
 * - played_at: Always editable (subject to backdate limit)
 *
 * Note: Winner, format, and participants cannot be changed after match creation.
 */
export async function editMatch(
  matchId: string,
  updates: {
    notes?: string | null;
    playedAt?: string;
  },
): Promise<Result<null>> {
  const supabase = await createClient();

  // Get current user
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return { success: false, error: "Not authenticated" };
  }

  // Get match details
  const { data: match, error: matchError } = await supabase
    .from("matches")
    .select("id, created_by, ratings_applied_at")
    .eq("id", matchId)
    .single();

  if (matchError || !match) {
    return { success: false, error: "Match not found" };
  }

  // Only match creator can edit
  if (match.created_by !== user.id) {
    return {
      success: false,
      error: "Only the match creator can edit match details",
    };
  }

  // Build update object
  const updateData: Record<string, unknown> = {};

  if (updates.notes !== undefined) {
    updateData.notes = updates.notes;
  }

  if (updates.playedAt !== undefined) {
    // Validate played_at against backdate limit
    const { data: settings } = await supabase
      .from("app_settings")
      .select("value")
      .eq("key", "match_settings")
      .single();

    const matchSettings = settings?.value as { backdate_limit_days?: number } | null;
    const backdateLimitDays = matchSettings?.backdate_limit_days ?? 30;
    const backdateLimit = new Date();
    backdateLimit.setDate(backdateLimit.getDate() - backdateLimitDays);

    const playedAt = new Date(updates.playedAt);
    if (playedAt < backdateLimit) {
      return {
        success: false,
        error: `Match date cannot be more than ${backdateLimitDays} days in the past`,
      };
    }

    if (playedAt > new Date()) {
      return { success: false, error: "Match date cannot be in the future" };
    }

    updateData.played_at = updates.playedAt;

    // If ratings already applied and played_at changed, mark dirty for recalculation
    // (because rating history is date-ordered)
    if (match.ratings_applied_at) {
      console.log(
        `[RATING] updateMatchMetadata: Setting is_dirty=true for match ${matchId} (played_at changed post-rating)`,
      );
      updateData.is_dirty = true;
    }
  }

  if (Object.keys(updateData).length === 0) {
    return { success: false, error: "No valid updates provided" };
  }

  // Apply updates
  const { error: updateError } = await supabase
    .from("matches")
    .update(updateData)
    .eq("id", matchId);

  if (updateError) {
    console.error(`[RATING] editMatch: FAILED to update match ${matchId} - ${updateError.message}`);
    return {
      success: false,
      error: `Failed to update: ${updateError.message}`,
    };
  }

  if (updateData.is_dirty) {
    console.log(`[RATING] editMatch: Successfully set is_dirty=true for match ${matchId}`);
  }

  // Revalidate pages
  revalidatePath(`/match/${matchId}`);
  revalidatePath("/matches");

  return { success: true, data: null };
}

/**
 * Update a participant's deck.
 *
 * Deck updates are always allowed (even post-lock) because:
 * - Users may have forgotten to set their deck initially
 * - It corrects commander stats tracking
 *
 * If ratings have already been applied, this marks the match as dirty
 * for future recalculation.
 */
export async function updateMatchParticipantDeck(
  participantId: string,
  deckId: string,
): Promise<Result<null>> {
  console.log(`[RATING] updateMatchParticipantDeck: START participantId=${participantId}, newDeckId=${deckId}`);
  const supabase = await createClient();

  // Get current user
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    console.log(`[RATING] updateMatchParticipantDeck: ABORT - not authenticated`);
    return { success: false, error: "Not authenticated" };
  }

  // Get the participant with match info AND current deck info
  const { data: participant, error: fetchError } = await supabase
    .from("match_participants")
    .select(
      `
      id, 
      match_id, 
      user_id, 
      confirmed_at,
      deck_id,
      current_deck:decks!match_participants_deck_id_fkey(id, bracket, deck_name, commander_name),
      match:matches!inner(ratings_applied_at, is_dirty)
    `,
    )
    .eq("id", participantId)
    .single();

  if (fetchError || !participant) {
    console.log(`[RATING] updateMatchParticipantDeck: ABORT - participant not found: ${fetchError?.message}`);
    return { success: false, error: "Participant slot not found" };
  }

  if (participant.user_id !== user.id) {
    return { success: false, error: "You can only update your own deck" };
  }

  // Get the old deck info for logging
  const oldDeck = participant.current_deck as { id: string; bracket: number; deck_name: string | null; commander_name: string } | null;
  const oldDeckDisplayName = oldDeck?.deck_name || oldDeck?.commander_name || 'Unknown';
  console.log(`[RATING] updateMatchParticipantDeck: Current deck: id=${oldDeck?.id ?? 'none'}, bracket=${oldDeck?.bracket ?? 'none'}, name="${oldDeckDisplayName}"`);

  // Verify the deck belongs to the user AND get its bracket
  const { data: newDeck, error: deckError } = await supabase
    .from("decks")
    .select("id, owner_id, bracket, deck_name, commander_name")
    .eq("id", deckId)
    .single();

  if (deckError || !newDeck) {
    console.log(`[RATING] updateMatchParticipantDeck: ABORT - new deck not found: ${deckError?.message}`);
    return { success: false, error: "Deck not found" };
  }

  if (newDeck.owner_id !== user.id) {
    return { success: false, error: "You can only use your own decks" };
  }

  const newDeckDisplayName = newDeck.deck_name || newDeck.commander_name || 'Unknown';
  console.log(`[RATING] updateMatchParticipantDeck: New deck: id=${newDeck.id}, bracket=${newDeck.bracket}, name="${newDeckDisplayName}"`);
  
  // Check if bracket is actually changing
  const bracketChanged = oldDeck?.bracket !== newDeck.bracket;
  console.log(`[RATING] updateMatchParticipantDeck: Bracket change: ${oldDeck?.bracket ?? 'none'} → ${newDeck.bracket} (changed=${bracketChanged})`);

  // Update the deck
  const result = await updateParticipantDeck(supabase, participantId, deckId);

  if (!result.success) {
    console.log(`[RATING] updateMatchParticipantDeck: ABORT - failed to update deck: ${result.error}`);
    return { success: false, error: result.error };
  }

  console.log(`[RATING] updateMatchParticipantDeck: deck_id updated in match_participants`);

  // If ratings have already been applied, mark match as dirty for recalculation
  const matchInfo = participant.match as { ratings_applied_at: string | null; is_dirty: boolean };
  console.log(`[RATING] updateMatchParticipantDeck: Match state: ratings_applied_at=${matchInfo.ratings_applied_at ?? 'null'}, is_dirty=${matchInfo.is_dirty}`);
  
  if (matchInfo.ratings_applied_at) {
    console.log(
      `[RATING] updateMatchParticipantDeck: Calling mark_match_dirty for match ${participant.match_id} (deck changed post-rating, bracket ${oldDeck?.bracket ?? 'none'} → ${newDeck.bracket})`,
    );
    // Use RPC function to bypass RLS (participants aren't the match creator)
    const { data: wasUpdated, error: dirtyError } = await supabase
      .rpc("mark_match_dirty", { p_match_id: participant.match_id });
    
    if (dirtyError) {
      console.error(`[RATING] updateMatchParticipantDeck: FAILED to set is_dirty - ${dirtyError.message}`);
    } else if (!wasUpdated) {
      console.warn(`[RATING] updateMatchParticipantDeck: mark_match_dirty returned false for match ${participant.match_id} (unexpected - ratings_applied_at exists)`);
    } else {
      console.log(`[RATING] updateMatchParticipantDeck: SUCCESS - match ${participant.match_id} marked dirty for recalculation`);
    }
  } else {
    console.log(`[RATING] updateMatchParticipantDeck: Skipping dirty marking - ratings not yet applied`);
  }

  // Revalidate pages
  revalidatePath(`/match/${participant.match_id}`);
  revalidatePath("/matches");

  console.log(`[RATING] updateMatchParticipantDeck: COMPLETE for match ${participant.match_id}`);
  return { success: true, data: null };
}
