"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import {
  addPodGuest as addPodGuestDb,
  decidePodPlayerClaim as decidePodPlayerClaimDb,
  getOrCreatePodPlayerInvite,
  getOrCreatePodInvite,
  joinPodByInvite as joinPodByInviteDb,
  requestPodGuestClaim as requestPodGuestClaimDb,
  requestPodPlayerClaim as requestPodPlayerClaimDb,
} from "@/lib/supabase/pod-players";
import { checkRateLimit } from "@/lib/rate-limit";
import type { Result } from "@/types";

/**
 * The invite link path for a guest pod player (/join/<token>). Any member
 * of the pod can get it; the database checks membership.
 */
export async function getPodPlayerInviteLink(
  podPlayerId: string,
): Promise<Result<string>> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return { success: false, error: "Not authenticated" };
  }

  const result = await getOrCreatePodPlayerInvite(supabase, podPlayerId);
  if (!result.success) {
    return result;
  }
  return { success: true, data: `/join/${result.data}` };
}

/**
 * Ask to claim a guest pod player from its invite link. The pod owner gets a
 * notification and approves or declines; nothing moves until then. The pod
 * owner's own claim is applied at once.
 */
export async function requestPodPlayerClaim(
  token: string,
): Promise<Result<{ status: "pending" | "claimed"; collectionId: string }>> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return { success: false, error: "Not authenticated" };
  }

  const rateLimit = checkRateLimit(`${user.id}:requestPodPlayerClaim`, 10, 60_000);
  if (!rateLimit.allowed) {
    return {
      success: false,
      error: "Too many tries. Please wait a moment and try again.",
    };
  }

  const result = await requestPodPlayerClaimDb(supabase, token);
  if (!result.success) {
    return result;
  }

  revalidatePath(`/join/${token}`);
  if (result.data.status === "claimed") {
    revalidateClaim(result.data.collectionId);
  }
  return result;
}

/**
 * The pod owner approves or declines a claim request. Approving moves every
 * game the guest played onto the requester's account, makes decks from the
 * guest's commanders and adds the requester to the pod.
 */
export async function decidePodPlayerClaim(
  requestId: string,
  approve: boolean,
): Promise<Result<string>> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return { success: false, error: "Not authenticated" };
  }

  const result = await decidePodPlayerClaimDb(supabase, requestId, approve);
  if (!result.success) {
    return result;
  }
  revalidateClaim(result.data);
  return result;
}

/**
 * Add a guest to a pod from its members page, without logging a game.
 */
export async function addPodGuest(
  collectionId: string,
  name: string,
  commanderName: string | null,
): Promise<Result<string>> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return { success: false, error: "Not authenticated" };
  }

  const trimmed = name.trim();
  if (!trimmed) {
    return { success: false, error: "Enter the guest's name." };
  }

  const result = await addPodGuestDb(supabase, collectionId, trimmed, commanderName?.trim() || null);
  if (result.success) {
    revalidatePath(`/collections/${collectionId}/members`);
  }
  return result;
}

function revalidateClaim(collectionId: string) {
  revalidatePath(`/collections/${collectionId}`, "layout");
  revalidatePath("/dashboard");
  revalidatePath("/matches");
  revalidatePath("/decks");
}

/**
 * The pod's invite link path (/invite/<token>). Any member of the pod can
 * get it; the database checks membership.
 */
export async function getPodInviteLink(collectionId: string): Promise<Result<string>> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return { success: false, error: "Not authenticated" };
  }
  const result = await getOrCreatePodInvite(supabase, collectionId);
  if (!result.success) {
    return result;
  }
  return { success: true, data: `/invite/${result.data}` };
}

/** Join a pod from its invite link. Returns the pod id. */
export async function joinPodByInvite(token: string): Promise<Result<string>> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return { success: false, error: "Not authenticated" };
  }
  const result = await joinPodByInviteDb(supabase, token);
  if (result.success) {
    revalidatePath(`/invite/${token}`);
    revalidatePath(`/collections/${result.data}`, "layout");
    revalidatePath("/collections");
    revalidatePath("/");
  }
  return result;
}

/**
 * Ask to be one of the pod's guests from the pod's invite link. The pod owner
 * gets a notification and approves or declines; nothing moves until then.
 */
export async function requestPodGuestClaim(
  token: string,
  podPlayerId: string,
): Promise<Result<{ status: "pending" | "claimed"; collectionId: string }>> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return { success: false, error: "Not authenticated" };
  }

  const rateLimit = checkRateLimit(`${user.id}:requestPodPlayerClaim`, 10, 60_000);
  if (!rateLimit.allowed) {
    return {
      success: false,
      error: "Too many tries. Please wait a moment and try again.",
    };
  }

  const result = await requestPodGuestClaimDb(supabase, token, podPlayerId);
  if (!result.success) {
    return result;
  }
  revalidatePath(`/invite/${token}`);
  if (result.data.status === "claimed") {
    revalidateClaim(result.data.collectionId);
  }
  return result;
}
