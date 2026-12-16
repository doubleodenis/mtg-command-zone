"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import {
  claimPodPlayer as claimPodPlayerDb,
  getOrCreatePodPlayerInvite,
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
 * Claim a guest pod player from its invite link. Every match the guest
 * played moves to the caller's account, the guest's commanders become
 * decks, and the caller joins the pod. Returns the pod id.
 */
export async function claimPodPlayer(token: string): Promise<Result<string>> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return { success: false, error: "Not authenticated" };
  }

  const rateLimit = checkRateLimit(`${user.id}:claimPodPlayer`, 10, 60_000);
  if (!rateLimit.allowed) {
    return {
      success: false,
      error: "Too many tries. Please wait a moment and try again.",
    };
  }

  const result = await claimPodPlayerDb(supabase, token);
  if (!result.success) {
    return result;
  }

  revalidatePath(`/collections/${result.data}`);
  revalidatePath("/dashboard");
  revalidatePath("/matches");
  revalidatePath("/decks");
  return result;
}
