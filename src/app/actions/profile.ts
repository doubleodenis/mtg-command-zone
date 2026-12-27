"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { removeUnusedAvatars } from "@/lib/supabase/avatars";
import { updateProfile } from "@/lib/supabase/profiles";
import { cleanDisplayName, displayNameProblem, usernameProblem } from "@/lib/profile-rules";
import { checkRateLimit } from "@/lib/rate-limit";
import type { Profile, Result } from "@/types";

type ProfileUpdates = Parameters<typeof updateProfile>[2];

async function saveProfile(updates: ProfileUpdates): Promise<Result<Profile>> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { success: false, error: "Log in again to save this." };

  if (!checkRateLimit(`${user.id}:saveProfile`, 20, 60_000).allowed) {
    return { success: false, error: "Too many tries. Wait a moment and try again." };
  }

  const result = await updateProfile(supabase, user.id, updates);
  if (!result.success) return result;

  if (updates.avatar_url !== undefined) {
    await removeUnusedAvatars(supabase, user.id, [result.data.avatarUrl]);
  }
  // The name and avatar show in the navbar on every page
  revalidatePath("/", "layout");
  return result;
}

/** Finishes /welcome: the player's first display name, username and avatar. */
export async function completeProfileSetup(input: {
  displayName: string;
  username: string;
  avatar: string | null;
}): Promise<Result<Profile>> {
  const problem = displayNameProblem(input.displayName) ?? usernameProblem(input.username);
  if (problem) return { success: false, error: problem };
  return saveProfile({
    display_name: cleanDisplayName(input.displayName),
    username: input.username,
    avatar_url: input.avatar,
    onboarded_at: new Date().toISOString(),
  });
}

export async function updateProfileDetails(input: {
  displayName: string;
  avatar: string | null;
}): Promise<Result<Profile>> {
  const problem = displayNameProblem(input.displayName);
  if (problem) return { success: false, error: problem };
  return saveProfile({ display_name: cleanDisplayName(input.displayName), avatar_url: input.avatar });
}

export async function changeUsername(username: string): Promise<Result<Profile>> {
  const problem = usernameProblem(username);
  if (problem) return { success: false, error: problem };
  return saveProfile({ username });
}
