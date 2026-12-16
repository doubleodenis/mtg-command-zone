"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { claimPodPlayer } from "@/app/actions/pod-player";

interface ClaimPodPlayerFormProps {
  token: string;
  guestName: string;
}

export function ClaimPodPlayerForm({
  token,
  guestName,
}: ClaimPodPlayerFormProps) {
  const router = useRouter();
  const [isClaiming, setIsClaiming] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  const handleClaim = async () => {
    setIsClaiming(true);
    setError(null);
    const result = await claimPodPlayer(token);
    if (!result.success) {
      setError(result.error);
      setIsClaiming(false);
      return;
    }
    router.push(`/collections/${result.data}`);
  };

  return (
    <div className="space-y-2">
      <Button onClick={handleClaim} disabled={isClaiming}>
        {isClaiming ? "Claiming..." : `This is me, I'm ${guestName}`}
      </Button>
      {error && (
        <p role="alert" className="text-loss text-sm">
          {error}
        </p>
      )}
    </div>
  );
}
