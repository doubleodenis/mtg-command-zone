"use client";

import * as React from "react";
import { Button } from "@/components/ui/button";
import { getPodPlayerInviteLink } from "@/app/actions/pod-player";

interface CopyInviteLinkButtonProps {
  podPlayerId: string;
  guestName: string;
}

/**
 * Copies a guest pod player's invite link. Whoever opens it signed in
 * becomes that player and gets every match the guest played.
 */
export function CopyInviteLinkButton({
  podPlayerId,
  guestName,
}: CopyInviteLinkButtonProps) {
  const [state, setState] = React.useState<
    "idle" | "loading" | "copied" | "error"
  >("idle");
  const [link, setLink] = React.useState<string | null>(null);

  const handleCopy = async () => {
    setState("loading");
    const result = await getPodPlayerInviteLink(podPlayerId);
    if (!result.success) {
      setState("error");
      return;
    }
    const url = `${window.location.origin}${result.data}`;
    setLink(url);
    try {
      await navigator.clipboard.writeText(url);
      setState("copied");
    } catch {
      // Clipboard can be blocked; the link is shown below to copy by hand.
      setState("idle");
    }
  };

  return (
    <div className="flex flex-col items-end gap-1">
      <Button
        variant="secondary"
        size="sm"
        onClick={handleCopy}
        disabled={state === "loading"}
        aria-label={
          state === "copied"
            ? `Invite link for ${guestName} copied`
            : `Copy invite link for ${guestName}`
        }
      >
        {state === "loading"
          ? "Getting link..."
          : state === "copied"
            ? "Link copied"
            : "Copy invite link"}
      </Button>
      {state === "error" && (
        <span className="text-loss text-xs">
          Couldn&apos;t get the link. Try again.
        </span>
      )}
      {link && state !== "copied" && (
        <input
          readOnly
          value={link}
          aria-label={`Invite link for ${guestName}`}
          onFocus={(e) => e.currentTarget.select()}
          className="border-card-border bg-card text-text-2 w-56 rounded border px-2 py-1 text-xs"
        />
      )}
    </div>
  );
}
