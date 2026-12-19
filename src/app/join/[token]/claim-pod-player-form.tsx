"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { requestPodPlayerClaim } from "@/app/actions/pod-player";

interface ClaimPodPlayerFormProps {
  token: string;
  guestName: string;
  /** The pod owner's claim needs no approval, so the button says so */
  isPodOwner: boolean;
}

/**
 * "This is me": asks the pod owner to approve, or claims at once for the
 * pod owner. The page re-renders to show the pending request.
 */
export function ClaimPodPlayerForm({ token, guestName, isPodOwner }: ClaimPodPlayerFormProps) {
  const router = useRouter();
  const [isSending, setIsSending] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  const handleClaim = async () => {
    setIsSending(true);
    setError(null);
    const result = await requestPodPlayerClaim(token);
    if (!result.success) {
      setError(result.error);
      setIsSending(false);
      return;
    }
    if (result.data.status === "claimed") {
      router.push(`/collections/${result.data.collectionId}`);
      return;
    }
    router.refresh();
  };

  return (
    <div className="space-y-2">
      <Button onClick={handleClaim} disabled={isSending}>
        {isSending
          ? "Sending..."
          : isPodOwner
            ? `This is me, I'm ${guestName}`
            : `This is me, ask to be ${guestName}`}
      </Button>
      {error && (
        <p role="alert" className="text-loss text-sm">
          {error}
        </p>
      )}
    </div>
  );
}
