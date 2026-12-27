import { redirect } from "next/navigation";
import { AuthCard } from "@/components/layout";
import { accountProvider } from "@/lib/avatar";
import { cleanDisplayName, DISPLAY_NAME_MAX, suggestUsername } from "@/lib/profile-rules";
import { safeRedirectPath } from "@/lib/safe-redirect";
import { getProfileById, isUsernameAvailable } from "@/lib/supabase/profiles";
import { createClient } from "@/lib/supabase/server";
import { ProfileSetupForm } from "./profile-setup-form";

export const dynamic = "force-dynamic";
export const metadata = { title: "Set up your profile | CommandZone" };

/** The name on their Discord or Google account, as a starting point. */
function startingName(metadata: Record<string, unknown>): string {
  const claims = metadata.custom_claims as { global_name?: unknown } | undefined;
  const name = [metadata.display_name, claims?.global_name, metadata.full_name, metadata.name].find(
    (value): value is string => typeof value === "string" && value.trim() !== "",
  );
  return [...cleanDisplayName(name ?? "")].slice(0, DISPLAY_NAME_MAX).join("").trim();
}

/**
 * The step between signing up and the app: pick the name, username and avatar
 * other players will see. The middleware sends every new account here, then
 * `next` carries on to the page they opened.
 */
export default async function WelcomePage({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const next = safeRedirectPath((await searchParams).next);
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect(`/login?redirectTo=${encodeURIComponent(next)}`);

  const result = await getProfileById(supabase, user.id);
  if (!result.success) throw new Error(`Couldn't load the profile to set up: ${result.error}`);
  const profile = result.data;
  if (profile.onboardedAt) redirect(next);

  const displayName = startingName(user.user_metadata);
  const suggestion = suggestUsername(displayName);
  const suggestionFree = suggestion !== "" && (await isUsernameAvailable(supabase, suggestion));

  return (
    <AuthCard className="overflow-hidden p-0">
      <ProfileSetupForm
        userId={user.id}
        initialDisplayName={displayName}
        initialUsername={suggestionFree ? suggestion : ""}
        initialAvatar={profile.avatarUrl}
        provider={accountProvider(user)}
        next={next}
      />
    </AuthCard>
  );
}
