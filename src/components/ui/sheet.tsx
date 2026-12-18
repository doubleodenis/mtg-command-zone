"use client";

import * as React from "react";
import * as DialogPrimitive from "@radix-ui/react-dialog";
import { X } from "lucide-react";
import { cn } from "@/lib/utils";

/**
 * A panel that slides in over the page: a bottom sheet on phones and a
 * side panel from the right on wider screens. Built on Radix Dialog, so it
 * traps focus and closes on Escape and outside taps.
 */
const Sheet = DialogPrimitive.Root;
const SheetTrigger = DialogPrimitive.Trigger;
const SheetClose = DialogPrimitive.Close;

interface SheetContentProps
  extends React.ComponentPropsWithoutRef<typeof DialogPrimitive.Content> {
  title: string;
  /** Visible heading; the title is always there for screen readers */
  showTitle?: boolean;
  footer?: React.ReactNode;
}

const SheetContent = React.forwardRef<
  React.ComponentRef<typeof DialogPrimitive.Content>,
  SheetContentProps
>(({ className, children, title, showTitle = true, footer, ...props }, ref) => (
  <DialogPrimitive.Portal>
    <DialogPrimitive.Overlay
      className={cn(
        "fixed inset-0 z-[120] bg-black/60",
        "data-[state=open]:animate-fade-in data-[state=closed]:animate-fade-out",
      )}
    />
    <DialogPrimitive.Content
      ref={ref}
      aria-describedby={undefined}
      className={cn(
        "fixed z-[121] flex flex-col border-card-border bg-card shadow-[0_-8px_24px_rgba(0,0,0,0.45)] outline-none",
        // Phone: bottom sheet
        "inset-x-0 bottom-0 max-h-[85dvh] rounded-t-2xl border-t",
        "data-[state=open]:animate-sheet-up data-[state=closed]:animate-sheet-down",
        // Wider: side panel
        "sm:inset-y-0 sm:right-0 sm:left-auto sm:max-h-none sm:w-[400px] sm:rounded-none sm:rounded-l-xl sm:border-t-0 sm:border-l",
        "sm:data-[state=open]:animate-sheet-left sm:data-[state=closed]:animate-sheet-right",
        className,
      )}
      {...props}
    >
      <div className="mx-auto mt-2.5 h-1 w-9 shrink-0 rounded-full bg-card-border sm:hidden" />
      <div
        className={cn(
          "flex items-center justify-between gap-3 px-4 pt-3 pb-2",
          !showTitle && "sr-only",
        )}
      >
        <DialogPrimitive.Title className="font-display text-lg font-bold text-text-1">
          {title}
        </DialogPrimitive.Title>
        <DialogPrimitive.Close
          className="rounded-md p-1.5 text-text-2 transition-colors hover:bg-bg-overlay hover:text-text-1"
          aria-label="Close"
        >
          <X className="h-4 w-4" />
        </DialogPrimitive.Close>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto px-4 pb-4">{children}</div>
      {footer && (
        <div className="border-t border-card-border px-4 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
          {footer}
        </div>
      )}
    </DialogPrimitive.Content>
  </DialogPrimitive.Portal>
));
SheetContent.displayName = "SheetContent";

export { Sheet, SheetTrigger, SheetClose, SheetContent };
