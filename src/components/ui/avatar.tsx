"use client";

import * as React from "react";
import { resolveAvatarSrc } from "@/lib/avatar";
import { cn, getInitials } from "@/lib/utils";

export type AvatarSize = "xs" | "sm" | "md" | "lg" | "xl";

interface AvatarProps {
  /** The profile's stored avatar: an upload, a commander, or a photo URL */
  src?: string | null;
  alt?: string;
  fallback?: string;
  size?: AvatarSize;
  className?: string;
}

const sizeClasses: Record<AvatarSize, string> = {
  xs: "h-6 w-6 text-2xs",
  sm: "h-7 w-7 text-xs",
  md: "h-avatar w-avatar text-sm",
  lg: "h-14 w-14 text-base",
  xl: "h-20 w-20 text-xl",
};

export function Avatar({ src, alt = "", fallback, size = "md", className }: AvatarProps) {
  const imageSrc = resolveAvatarSrc(src);
  const [failedSrc, setFailedSrc] = React.useState<string | null>(null);
  const initials = fallback ? getInitials(fallback) : alt ? getInitials(alt) : "?";

  return (
    <div
      className={cn(
        "relative shrink-0 rounded-full overflow-hidden",
        "bg-card border border-card-border",
        "flex items-center justify-center",
        "font-display font-medium text-text-2",
        sizeClasses[size],
        className
      )}
    >
      {imageSrc && imageSrc !== failedSrc ? (
        // Already small, so it skips the image optimizer
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={imageSrc}
          alt={alt}
          loading="lazy"
          referrerPolicy="no-referrer"
          className="absolute inset-0 h-full w-full object-cover"
          onError={() => setFailedSrc(imageSrc)}
        />
      ) : (
        <span>{initials}</span>
      )}
    </div>
  );
}
