"use client";

import { Sheet, SheetContent } from "@/components/ui/sheet";
import { DeckForm } from "./deck-form";
import type { Deck } from "@/types";

/**
 * The deck form in a sheet, for making a deck without leaving the page you're
 * on (logging a game, confirming one, or setting the deck you played).
 */
export function NewDeckSheet({
  open,
  onOpenChange,
  onCreated,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onCreated: (deck: Deck) => void;
}) {
  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent title="New deck">
        <DeckForm
          onCreated={(created) => {
            onCreated(created);
            onOpenChange(false);
          }}
          onCancel={() => onOpenChange(false)}
        />
      </SheetContent>
    </Sheet>
  );
}
