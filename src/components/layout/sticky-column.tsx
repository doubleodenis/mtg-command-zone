"use client";

import * as React from "react";
import { cn } from "@/lib/utils";

interface StickyColumnProps {
  children: React.ReactNode;
  className?: string;
}

/**
 * A side column that stays in view on desktop while the main column scrolls.
 * One that fits the screen sticks below the top bar. A taller one scrolls until
 * its end is in view and sticks there, so nothing in it is out of reach.
 */
export function StickyColumn({ children, className }: StickyColumnProps) {
  const ref = React.useRef<HTMLElement>(null);

  React.useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const observer = new ResizeObserver(() => {
      el.style.setProperty("--column-height", `${el.offsetHeight}px`);
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  return (
    <aside
      ref={ref}
      className={cn(
        "lg:sticky lg:top-[min(var(--spacing-topbar)+1.5rem,100dvh-var(--column-height,0px)-1.5rem)]",
        className,
      )}
    >
      {children}
    </aside>
  );
}
