import { redirect } from "next/navigation";
import Link from "next/link";
import { Users } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { getPodInvite } from "@/lib/supabase/pod-players";
import { PageHeader } from "@/components/layout";
import { Card, CardContent } from "@/components/ui/card";
import { MetaBadge } from "@/components/match/match-preview-card";
import { JoinPodButton, PodGuestClaimList } from "./pod-invite-actions";

export const dynamic = "force-dynamic";

interface PageProps {
  params: Promise<{ token: string }>;
}

// Tokens are 64 hex characters (see pod_invites in migration 040).
const TOKEN_PATTERN = /^[0-9a-f]{64}$/;

/**
 * A pod's invite link. Signed out, it sends the visitor to sign in and back
 * here. Signed in, it offers to join the pod and lists the pod's unclaimed
 * guests: "That's me" asks the pod owner, who approves before any game moves.
 */
export default async function PodInvitePage({ params }: PageProps) {
  const { token } = await params;

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    redirect(`/login?redirectTo=${encodeURIComponent(`/invite/${token}`)}`);
  }

  const result = TOKEN_PATTERN.test(token)
    ? await getPodInvite(supabase, token)
    : null;
  const invite = result?.success ? result.data : null;

  if (!invite) {
    return (
      <div className="mx-auto w-full max-w-xl space-y-6 px-4 py-10">
        <PageHeader title="Invite link not found" />
        <Card>
          <CardContent className="space-y-4 p-6">
            <p className="text-text-2">
              This invite link isn&apos;t valid any more. Ask someone in the pod
              to copy it again.
            </p>
            <Link
              href="/"
              className="text-accent hover:text-accent-fill text-sm"
            >
              Go to your dashboard
            </Link>
          </CardContent>
        </Card>
      </div>
    );
  }

  // Guests come first, so someone who played here as a guest claims that
  // spot instead of joining as a new player.
  const hasGuests = invite.guests.length > 0;

  return (
    <div className="mx-auto w-full max-w-xl space-y-6 px-4 py-10">
      <div className="space-y-3">
        <p className="text-text-2 text-sm font-semibold">
          You&apos;re invited to
        </p>
        <h1 className="font-display text-text-1 flex items-center gap-2.5 text-3xl font-bold">
          <Users className="text-accent h-7 w-7 shrink-0" />
          <span className="min-w-0 truncate">{invite.collectionName}</span>
        </h1>
        <div className="flex flex-wrap gap-1.5">
          <MetaBadge>
            {invite.memberCount}{" "}
            {invite.memberCount === 1 ? "member" : "members"}
          </MetaBadge>
          {invite.guests.length > 0 && (
            <MetaBadge>
              {invite.guests.length}{" "}
              {invite.guests.length === 1 ? "guest" : "guests"}
            </MetaBadge>
          )}
          {invite.ownerUsername && (
            <MetaBadge>Owner @{invite.ownerUsername}</MetaBadge>
          )}
        </div>
      </div>

      {invite.guests.length > 0 && (
        <section className="space-y-3">
          <div>
            <h2 className="font-display text-text-1 text-lg font-bold">
              Played here as a guest?
            </h2>
            <p className="text-text-2 text-sm">
              {invite.isOwner
                ? "Their games move to your account."
                : "The pod owner approves, then their games move to your account."}
            </p>
          </div>
          <PodGuestClaimList
            token={token}
            guests={invite.guests}
            isOwner={invite.isOwner}
          />
        </section>
      )}
      <Card>
        <CardContent className="flex flex-wrap items-center justify-between gap-3 p-5">
          {invite.isMember ? (
            <>
              <p className="text-text-1 font-semibold">
                You&apos;re in this pod
              </p>
              <Link
                href={`/collections/${invite.collectionId}`}
                className="text-accent hover:text-accent-fill text-sm font-semibold"
              >
                Open pod
              </Link>
            </>
          ) : (
            <>
              <p className="text-text-2 text-sm">
                {hasGuests
                  ? "Not one of these guests?"
                  : "Log games and climb its leaderboard."}
              </p>
              <JoinPodButton
                token={token}
                podName={invite.collectionName}
                variant={hasGuests ? "secondary" : "primary"}
              />
            </>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
