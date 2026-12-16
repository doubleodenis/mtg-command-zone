import { redirect } from "next/navigation";
import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { getPodPlayerInvite } from "@/lib/supabase/pod-players";
import { PageHeader } from "@/components/layout";
import { Card, CardContent } from "@/components/ui/card";
import { ClaimPodPlayerForm } from "./claim-pod-player-form";

export const dynamic = "force-dynamic";

interface PageProps {
  params: Promise<{ token: string }>;
}

// Tokens are 64 hex characters (see pod_player_invites in migration 033).
const TOKEN_PATTERN = /^[0-9a-f]{64}$/;

function InviteMessage({ title, body }: { title: string; body: string }) {
  return (
    <div className="max-w-xl space-y-6">
      <PageHeader title={title} />
      <Card>
        <CardContent className="space-y-4 p-6">
          <p className="text-text-2">{body}</p>
          <Link href="/" className="text-accent hover:text-accent-fill text-sm">
            Go to your dashboard
          </Link>
        </CardContent>
      </Card>
    </div>
  );
}

/**
 * Invite link for a guest pod player. Opening it signed in shows the pod,
 * the guest's name and what they played; "This is me" claims the guest.
 */
export default async function JoinPodPlayerPage({ params }: PageProps) {
  const { token } = await params;

  if (!TOKEN_PATTERN.test(token)) {
    return (
      <InviteMessage
        title="Invite link not found"
        body="This invite link isn't valid. Ask someone in the pod to copy it again from the pod's members page."
      />
    );
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    redirect(`/login?redirectTo=${encodeURIComponent(`/join/${token}`)}`);
  }

  const inviteResult = await getPodPlayerInvite(supabase, token);
  const invite = inviteResult.success ? inviteResult.data : null;

  if (!invite) {
    return (
      <InviteMessage
        title="Invite link not found"
        body="This invite link isn't valid any more. Ask someone in the pod to copy it again from the pod's members page."
      />
    );
  }

  if (invite.isClaimed) {
    return (
      <InviteMessage
        title="Already claimed"
        body={`${invite.displayName} in ${invite.collectionName} already has an account.`}
      />
    );
  }

  return (
    <div className="max-w-xl space-y-6">
      <PageHeader
        title={`Are you ${invite.displayName}?`}
        description={`You were logged as a guest in ${invite.collectionName}.`}
      />
      <Card>
        <CardContent className="space-y-4 p-6">
          <dl className="grid grid-cols-2 gap-4 text-sm">
            <div>
              <dt className="text-text-3">Matches</dt>
              <dd className="text-text-1 font-medium">{invite.matchCount}</dd>
            </div>
            <div>
              <dt className="text-text-3">Commanders</dt>
              <dd className="text-text-1 font-medium">
                {invite.commanderNames.length > 0
                  ? invite.commanderNames.join(", ")
                  : "None logged"}
              </dd>
            </div>
          </dl>
          <p className="text-text-2 text-sm">
            Claiming moves every match {invite.displayName} played onto your
            account
            {invite.commanderNames.length > 0
              ? ", adds their commanders to your decks"
              : ""}
            {invite.alreadyInPod
              ? ""
              : `, and adds you to ${invite.collectionName}`}
            .
          </p>
          <ClaimPodPlayerForm token={token} guestName={invite.displayName} />
        </CardContent>
      </Card>
    </div>
  );
}
