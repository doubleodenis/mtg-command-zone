"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Avatar } from "@/components/ui";
import { Button } from "@/components/ui/button";
import { decidePodPlayerClaim } from "@/app/actions/pod-player";
import type { PodPlayerClaimRequest } from "@/types";

/**
 * Someone asking to be a guest, with Approve and Decline (pod owner only).
 * The row goes away once answered, without waiting for the page to refresh.
 */
export function ClaimRequestRow({ request }: { request: PodPlayerClaimRequest }) {
  const router = useRouter();
  const [busy, setBusy] = React.useState<"approve" | "decline" | null>(null);
  const [answered, setAnswered] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const { requester, guestName } = request;
  const requesterName = requester.displayName || requester.username;

  const decide = async (approve: boolean) => {
    setBusy(approve ? "approve" : "decline");
    setError(null);
    const result = await decidePodPlayerClaim(request.id, approve);
    if (!result.success) {
      setError(result.error);
      setBusy(null);
      return;
    }
    setAnswered(true);
    router.refresh();
  };

  if (answered) return null;

  return (
    <div data-testid="claim-request" className="flex flex-wrap items-center gap-4 px-4 py-3">
      <Avatar src={requester.avatarUrl} fallback={requesterName} size="md" />
      <div className="min-w-0 flex-1">
        <p className="truncate font-medium text-text-1">
          <Link href={`/player/${requester.username}`} className="hover:text-accent">
            {requesterName}
          </Link>
        </p>
        <p className="truncate text-sm text-text-3">
          Says they&apos;re <span className="text-text-1">{guestName}</span>
        </p>
      </div>
      <div className="flex flex-col items-end gap-1">
        <div className="flex items-center gap-2">
          <Button
            size="sm"
            onClick={() => decide(true)}
            disabled={busy !== null}
            aria-label={`Approve ${requesterName} as ${guestName}`}
          >
            {busy === "approve" ? "Approving..." : "Approve"}
          </Button>
          <Button
            size="sm"
            variant="outline"
            onClick={() => decide(false)}
            disabled={busy !== null}
            aria-label={`Decline ${requesterName} as ${guestName}`}
          >
            Decline
          </Button>
        </div>
        {error && (
          <p role="alert" className="text-sm text-loss">
            {error}
          </p>
        )}
      </div>
    </div>
  );
}
