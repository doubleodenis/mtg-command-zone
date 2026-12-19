import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { getFormatSummaries } from "@/lib/supabase/formats";
import { getActiveDecks } from "@/lib/supabase/decks";
import { getProfileById } from "@/lib/supabase/profiles";
import { getUserCollections } from "@/lib/supabase/collections";
import { MatchForm } from "@/components/match/match-form";
import type { PodOption } from "@/components/match/match-form-types";

export default async function NewMatchPage({
  searchParams,
}: {
  searchParams: Promise<{ pod?: string }>;
}) {
  const { pod: requestedPodId } = await searchParams;
  const supabase = await createClient();

  // Check auth
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/login");
  }

  // Fetch formats, user's decks, profile, pods and the last match's pod in parallel
  const [formatsResult, decksResult, profileResult, collectionsResult, lastMatchResult] =
    await Promise.all([
      getFormatSummaries(supabase),
      getActiveDecks(supabase, user.id),
      getProfileById(supabase, user.id),
      getUserCollections(supabase, user.id),
      supabase
        .from("matches")
        .select("pod_id")
        .eq("created_by", user.id)
        .not("pod_id", "is", null)
        .order("created_at", { ascending: false })
        .limit(1)
        .maybeSingle(),
    ]);

  const formats = formatsResult.success ? formatsResult.data : [];
  const userDecks = decksResult.success ? decksResult.data : [];
  const profile = profileResult.success ? profileResult.data : null;
  const collections = collectionsResult.success ? collectionsResult.data : [];

  // Pods the user can log in: every pod they belong to, except ones where
  // only the owner logs matches. The personal pod goes last; until it
  // exists, a 'personal' option stands in for it.
  const pods: PodOption[] = collections
    .filter((c) => c.userRole === "owner" || c.matchAddPermission !== "owner_only")
    .sort((a, b) => Number(a.isPersonal) - Number(b.isPersonal) || a.name.localeCompare(b.name))
    .map((c) => ({
      id: c.id,
      name: c.isPersonal ? "Personal" : c.name,
      isPersonal: c.isPersonal,
      needsApproval:
        c.userRole !== "owner" && c.matchAddPermission === "any_member_approval_required",
    }));
  if (!pods.some((p) => p.isPersonal)) {
    pods.push({ id: "personal", name: "Personal", isPersonal: true, needsApproval: false });
  }

  // Open on the pod the user came from (Log game on a pod page), else the
  // pod of their last logged game, else the first pod.
  const lastPodId = lastMatchResult.data?.pod_id ?? null;
  const defaultPodId =
    requestedPodId && pods.some((p) => p.id === requestedPodId)
      ? requestedPodId
      : pods.some((p) => p.id === lastPodId)
        ? lastPodId!
        : pods[0].id;

  // Build current user search result for "Add yourself" option
  // Fallback to auth user data if profile not found
  const currentUser = profile ? {
    id: profile.id,
    username: profile.username,
    displayName: null,
    avatarUrl: profile.avatarUrl,
  } : {
    id: user.id,
    username: user.email?.split('@')[0] || 'You',
    displayName: null,
    avatarUrl: user.user_metadata?.avatar_url || null,
  };

  return (
    <div className="mx-auto max-w-2xl space-y-5">
      <h1 className="font-display text-2xl font-bold text-text-1">Log a game</h1>
      <MatchForm
        formats={formats}
        currentUserId={user.id}
        currentUserDecks={userDecks}
        currentUser={currentUser}
        pods={pods}
        defaultPodId={defaultPodId}
      />
    </div>
  );
}
