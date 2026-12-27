"use client";

import * as React from "react";
import { Avatar } from "@/components/ui/avatar";
import { cn } from "@/lib/utils";

/** The avatar, name and username as other players see them, live while editing. */
export function PlayerPlate({
  name,
  username,
  avatar,
  className,
}: {
  name: string;
  /** Leave out where the username is shown elsewhere on the page */
  username?: string;
  avatar: string | null;
  className?: string;
}) {
  return (
    <div data-testid="player-plate" className={cn("flex items-center gap-4", className)}>
      <AvatarSwap src={avatar} name={name} />
      <div className="min-w-0">
        <p className={cn("truncate font-display text-xl font-bold", name.trim() ? "text-text-1" : "text-text-3")}>
          {name.trim() ? name : "Your name"}
        </p>
        {username !== undefined && (
          <p className={cn("truncate text-sm", username ? "text-text-2" : "text-text-3")}>@{username || "username"}</p>
        )}
      </div>
    </div>
  );
}

/** Fades a new picture in over the old one, so the change is easy to see. */
function AvatarSwap({ src, name }: { src: string | null; name: string }) {
  const [shown, setShown] = React.useState<{ src: string | null; previous?: string | null }>({ src });
  if (shown.src !== src) setShown({ src, previous: shown.src });
  const changed = shown.previous !== undefined;

  return (
    <div className="relative shrink-0">
      {changed && <Avatar src={shown.previous} fallback={name || "?"} size="xl" className="absolute inset-0" />}
      <Avatar
        key={src ?? "none"}
        src={src}
        fallback={name || "?"}
        size="xl"
        className={cn(
          changed &&
            "transition-[opacity,scale,filter] duration-200 ease-[cubic-bezier(0.23,1,0.32,1)] starting:scale-95 starting:opacity-0 starting:blur-[2px]",
        )}
      />
    </div>
  );
}
