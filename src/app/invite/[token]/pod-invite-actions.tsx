"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import {
  joinPodByInvite,
  requestPodGuestClaim,
} from "@/app/actions/pod-player";
import type { PodInviteGuest, PodPlayerClaimStatus } from "@/types";

/** Join the pod, then open it. */
export function JoinPodButton({
  token,
  podName,
  variant = "primary",
}: {
  token: string;
  podName: string;
  variant?: "primary" | "secondary";
}) {
  const router = useRouter();
  const [isJoining, setIsJoining] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  const join = async () => {
    setIsJoining(true);
    setError(null);
    const result = await joinPodByInvite(token);
    if (!result.success) {
      setError(result.error);
      setIsJoining(false);
      return;
    }
    router.push(`/collections/${result.data}`);
  };

  return (
    <div className="space-y-1">
      <Button variant={variant} onClick={join} disabled={isJoining}>
        {isJoining ? "Joining..." : `Join ${podName}`}
      </Button>
      {error && (
        <p role="alert" className="text-loss text-sm">
          {error}
        </p>
      )}
    </div>
  );
}

/**
 * The pod's unclaimed guests. "That's me" asks the pod owner, and the row
 * shows the request waiting; the owner's own claim goes through at once.
 * The row's state is kept here rather than relying on a refresh.
 */
export function PodGuestClaimList({
  token,
  guests,
  isOwner,
}: {
  token: string;
  guests: PodInviteGuest[];
  isOwner: boolean;
}) {
  const router = useRouter();
  const [statuses, setStatuses] = React.useState<
    Record<string, PodPlayerClaimStatus | null>
  >(() =>
    Object.fromEntries(guests.map((g) => [g.podPlayerId, g.requestStatus])),
  );
  const [sending, setSending] = React.useState<string | null>(null);
  const [error, setError] = React.useState<string | null>(null);

  const claim = async (guest: PodInviteGuest) => {
    setSending(guest.podPlayerId);
    setError(null);
    const result = await requestPodGuestClaim(token, guest.podPlayerId);
    setSending(null);
    if (!result.success) {
      setError(result.error);
      return;
    }
    if (result.data.status === "claimed") {
      router.push(`/collections/${result.data.collectionId}`);
      return;
    }
    setStatuses((prev) => ({ ...prev, [guest.podPlayerId]: "pending" }));
  };

  return (
    <div className="space-y-2">
      <Card>
        <ul aria-label="Guests">
          {guests.map((guest) => {
            const status = statuses[guest.podPlayerId];
            return (
              <li
                key={guest.podPlayerId}
                data-testid="invite-guest"
                className="border-card-border flex items-center gap-3 px-4 py-3 not-first:border-t"
              >
                <div className="min-w-0 flex-1">
                  <p className="text-text-1 truncate font-bold">
                    {guest.displayName}
                  </p>
                  <p className="text-text-2 truncate text-sm">
                    {guest.commanderNames.length > 0
                      ? guest.commanderNames.join(", ")
                      : "No commander logged"}
                  </p>
                </div>
                <div className="w-14 shrink-0 text-right">
                  <p className="font-display text-text-1 text-base font-semibold tabular-nums">
                    {guest.matchCount}
                  </p>
                  <p className="text-text-3 text-xs">
                    {guest.matchCount === 1 ? "game" : "games"}
                  </p>
                </div>
                <div className="w-32 shrink-0 text-right">
                  {status === "pending" ? (
                    <span className="text-gold text-sm font-semibold">
                      Waiting for owner
                    </span>
                  ) : (
                    <Button
                      size="sm"
                      variant="secondary"
                      onClick={() => claim(guest)}
                      disabled={sending !== null}
                      aria-label={`I'm ${guest.displayName}`}
                    >
                      {sending === guest.podPlayerId
                        ? "Sending..."
                        : "That's me"}
                    </Button>
                  )}
                  {status === "declined" && (
                    <p className="text-loss mt-1 text-xs">Declined last time</p>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      </Card>
      {error && (
        <p role="alert" className="text-loss text-sm">
          {error}
        </p>
      )}
      {!isOwner && Object.values(statuses).includes("pending") && (
        <p className="text-text-3 text-sm">
          You&apos;ll get a notification when the pod owner answers.
        </p>
      )}
    </div>
  );
}
