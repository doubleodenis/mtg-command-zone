'use server'

import { revalidatePath } from 'next/cache'
import { createClient } from '@/lib/supabase/server'
import {
  updateParticipantDeck,
  createMatch,
} from "@/lib/supabase/matches";
import { getMatchRatingChanges } from "@/lib/supabase/pod-ratings";
import {
  addMatchToCollection,
  getCollectionById,
  isCollectionMember,
} from "@/lib/supabase/collections";
import { getOrCreatePersonalPod } from "@/lib/supabase/pod-players";
import { checkRateLimit } from "@/lib/rate-limit";
import type {
  Result,
  CreateMatchPayload,
  MatchData,
  ParticipantInput,
  ApprovalStatus,
  ParticipantStatus,
} from "@/types";

type ServerClient = Awaited<ReturnType<typeof createClient>>;

/**
 * The rating change a seat got from this match, or null when the seat
 * wasn't rated (the match waits for approval, or the seat for confirmation).
 * The database rates the pod's games in the same statement that changes
 * them (migration 034), so the change is there as soon as the write returns.
 */
async function seatDelta(
  supabase: ServerClient,
  matchId: string,
  participantId: string,
): Promise<number | null> {
  const { data: seat } = await supabase
    .from("match_participants")
    .select("pod_player_id")
    .eq("id", participantId)
    .single();
  if (!seat?.pod_player_id) return null;
  const changes = await getMatchRatingChanges(supabase, matchId);
  if (!changes.success) return null;
  return changes.data.get(seat.pod_player_id)?.delta ?? null;
}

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
 * 4. Returns the reporter's rating change in the pod.
 *
 * The database does the rest (migration 034): the reporter's seat is
 * confirmed, and so is everyone's when the pod doesn't ask players to
 * confirm their results. The pod's games are rated again as soon as the
 * match is on the pod's list.
 *
 * Winner cannot be changed after match creation.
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
}): Promise<Result<{ matchId: string; delta: number | null }>> {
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

  // Putting the match on the pod's list is what gets it rated.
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

  const { data: reporterSeat } = await supabase
    .from("match_participants")
    .select("id")
    .eq("match_id", match.id)
    .eq("user_id", user.id)
    .limit(1)
    .maybeSingle();
  const creatorDelta = reporterSeat
    ? await seatDelta(supabase, match.id, reporterSeat.id)
    : null;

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
 * Confirm your own seat in a match, optionally setting the deck you played.
 * Only needed in pods that ask players to confirm their results. The
 * database rates the pod's games again once the seat is confirmed.
 */
export async function confirmMatch(
  participantId: string,
  deckId?: string,
): Promise<Result<{ delta: number | null }>> {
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

  // A seat confirms with the deck that was played.
  if (!deckId && !participant.deck_id) {
    return { success: false, error: "Pick the deck you played" };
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
      console.error(
        `confirmMatch: failed to confirm participant ${participantId} - ${confirmError?.message ?? "update matched 0 rows"}`,
      );
      return { success: false, error: "Failed to confirm match participation" };
    }
  }

  revalidatePath("/dashboard");
  revalidatePath("/matches");
  revalidatePath(`/match/${participant.match_id}`);
  revalidatePath("/notifications");

  return {
    success: true,
    data: { delta: await seatDelta(supabase, participant.match_id, participantId) },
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
    .select("id, created_by")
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

    // A new date changes the order of the pod's games; the database rates
    // them again in that order.
    updateData.played_at = updates.playedAt;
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
    console.error(`editMatch: failed to update match ${matchId} - ${updateError.message}`);
    return {
      success: false,
      error: `Failed to update: ${updateError.message}`,
    };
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
 * A deck's bracket counts toward the rating, so the database rates the
 * pod's games again after the change.
 */
export async function updateMatchParticipantDeck(
  participantId: string,
  deckId: string,
): Promise<Result<null>> {
  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return { success: false, error: "Not authenticated" };
  }

  const { data: participant, error: fetchError } = await supabase
    .from("match_participants")
    .select("id, match_id, user_id")
    .eq("id", participantId)
    .single();

  if (fetchError || !participant) {
    return { success: false, error: "Participant slot not found" };
  }

  if (participant.user_id !== user.id) {
    return { success: false, error: "You can only update your own deck" };
  }

  const { data: newDeck, error: deckError } = await supabase
    .from("decks")
    .select("id, owner_id")
    .eq("id", deckId)
    .single();

  if (deckError || !newDeck) {
    return { success: false, error: "Deck not found" };
  }

  if (newDeck.owner_id !== user.id) {
    return { success: false, error: "You can only use your own decks" };
  }

  const result = await updateParticipantDeck(supabase, participantId, deckId);
  if (!result.success) {
    return { success: false, error: result.error };
  }

  revalidatePath(`/match/${participant.match_id}`);
  revalidatePath("/matches");

  return { success: true, data: null };
}
