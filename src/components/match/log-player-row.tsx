"use client";

import * as React from "react";
import Link from "next/link";
import { ChevronDown, ChevronUp, X } from "lucide-react";
import { cn } from "@/lib/utils";
import { CommanderArt } from "@/components/ui/commander-art";
import { ColorIdentity } from "@/components/ui/mana-pip";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { searchCommanders, type ScryfallCard } from "@/lib/scryfall/api";
import { BRACKET_NAMES } from "@/types";
import type { DeckSummary } from "@/types";
import type { ParticipantSlot } from "./match-form-types";

export function slotName(slot: ParticipantSlot): string {
  if (slot.type === "registered") return slot.displayName || slot.username || "Player";
  return slot.placeholderName || "Guest";
}

/** The commander shown for a seat: the picked deck's, or a guest's picked card */
export function slotCommander(slot: ParticipantSlot, decks: DeckSummary[]): DeckSummary | { commanderName: string } | null {
  if (slot.type === "registered") {
    return decks.find((d) => d.id === slot.deckId) ?? null;
  }
  return slot.commanderName ? { commanderName: slot.commanderName } : null;
}

interface LogPlayerRowProps {
  slot: ParticipantSlot;
  isYou: boolean;
  decks: DeckSummary[];
  onToggleWinner: () => void;
  onRemove: () => void;
  onSelectDeck: (deckId: string) => void;
  onSelectGuestCommander: (name: string) => void;
  /** Pentagram: seat number and the two enemies' names */
  seat?: { number: number; enemies: [string, string]; onUp?: () => void; onDown?: () => void };
}

/**
 * One player in the log form: large commander art first, then the player
 * and their commander, then a labeled Won button. Tapping the art or the
 * commander line opens the commander picker.
 */
export function LogPlayerRow({
  slot,
  isYou,
  decks,
  onToggleWinner,
  onRemove,
  onSelectDeck,
  onSelectGuestCommander,
  seat,
}: LogPlayerRowProps) {
  const [pickerOpen, setPickerOpen] = React.useState(false);
  const name = slotName(slot);
  const commander = slotCommander(slot, decks);
  const deck = commander && "id" in commander ? commander : null;
  const isGuest = slot.type === "placeholder";

  return (
    <li
      aria-label={name}
      className={cn(
        "flex items-center gap-3 py-2.5",
        slot.isWinner && "rounded-lg bg-win-subtle -mx-2 px-2",
      )}
    >
      {seat && (
        <div className="flex w-6 shrink-0 flex-col items-center text-text-3">
          <button
            type="button"
            onClick={seat.onUp}
            disabled={!seat.onUp}
            aria-label={`Move ${name} up a seat`}
            className="rounded p-0.5 hover:text-text-1 disabled:opacity-30"
          >
            <ChevronUp className="h-4 w-4" />
          </button>
          <span className="font-data text-xs text-text-2">{seat.number}</span>
          <button
            type="button"
            onClick={seat.onDown}
            disabled={!seat.onDown}
            aria-label={`Move ${name} down a seat`}
            className="rounded p-0.5 hover:text-text-1 disabled:opacity-30"
          >
            <ChevronDown className="h-4 w-4" />
          </button>
        </div>
      )}

      <Popover open={pickerOpen} onOpenChange={setPickerOpen}>
        <PopoverTrigger asChild>
          <button
            type="button"
            aria-label={`Pick ${isYou ? "your" : `${name}'s`} commander`}
            className={cn(
              "shrink-0 rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-ring",
              slot.isWinner ? "ring-2 ring-win" : isYou ? "ring-2 ring-accent-fill" : "ring-1 ring-card-border",
            )}
          >
            <CommanderArt
              commanderName={commander?.commanderName ?? null}
              fallbackName={name}
              className="h-[70px] w-24 sm:h-[90px] sm:w-32"
            />
          </button>
        </PopoverTrigger>
        <PopoverContent align="start" className="w-[min(92vw,340px)] p-0">
          {isGuest ? (
            <GuestCommanderSearch
              onPick={(card) => {
                onSelectGuestCommander(card);
                setPickerOpen(false);
              }}
            />
          ) : (
            <DeckList
              decks={decks}
              isYou={isYou}
              name={name}
              selectedId={slot.deckId}
              onPick={(id) => {
                onSelectDeck(id);
                setPickerOpen(false);
              }}
            />
          )}
        </PopoverContent>
      </Popover>

      <div className="min-w-0 flex-1">
        <div className="flex min-w-0 items-center gap-1.5">
          <span className="truncate font-bold text-text-1">{isYou ? "You" : name}</span>
          {isGuest && (
            <span className="shrink-0 rounded-[5px] border border-card-border px-1.5 text-[11px] leading-4 text-text-2">
              Guest
            </span>
          )}
          {deck && deck.colorIdentity.length > 0 && (
            <ColorIdentity colors={deck.colorIdentity} className="shrink-0" />
          )}
        </div>
        <button
          type="button"
          onClick={() => setPickerOpen(true)}
          className={cn(
            "block max-w-full truncate text-left text-sm",
            commander ? "text-text-2 hover:text-text-1" : "text-accent hover:underline",
          )}
        >
          {commander?.commanderName ?? "Pick a commander"}
        </button>
        {deck && (
          <span className="text-xs text-text-3">{BRACKET_NAMES[deck.bracket]}</span>
        )}
        {seat && (
          <span className="block truncate text-xs text-text-3">
            Enemies: {seat.enemies[0]}, {seat.enemies[1]}
          </span>
        )}
      </div>

      <button
        type="button"
        onClick={onToggleWinner}
        aria-pressed={slot.isWinner}
        aria-label={`${name} won`}
        className={cn(
          "shrink-0 rounded-lg border px-3 py-2 text-sm font-semibold transition-colors",
          slot.isWinner
            ? "border-win/60 bg-win/15 text-win"
            : "border-card-border text-text-2 hover:border-card-border-hi hover:text-text-1",
        )}
      >
        Won
      </button>

      <button
        type="button"
        onClick={onRemove}
        aria-label={`Remove ${name}`}
        className="shrink-0 rounded-md p-1.5 text-text-3 transition-colors hover:bg-bg-overlay hover:text-text-1"
      >
        <X className="h-4 w-4" />
      </button>
    </li>
  );
}

// ============================================
// Commander pickers
// ============================================

function DeckList({
  decks,
  isYou,
  name,
  selectedId,
  onPick,
}: {
  decks: DeckSummary[];
  isYou: boolean;
  name: string;
  selectedId?: string;
  onPick: (deckId: string) => void;
}) {
  if (decks.length === 0) {
    return (
      <div className="space-y-2 p-4 text-sm">
        <p className="font-semibold text-text-1">
          {isYou ? "You don't have a deck yet" : `${name} hasn't added a deck yet`}
        </p>
        {isYou ? (
          <Link href="/decks/new" className="text-accent hover:underline">
            Make a deck
          </Link>
        ) : (
          <p className="text-text-2">They can pick one later from the game&apos;s page.</p>
        )}
      </div>
    );
  }

  return (
    <div className="max-h-80 overflow-y-auto p-1.5" role="listbox" aria-label={`${isYou ? "Your" : `${name}'s`} decks`}>
      {decks.map((deck) => (
        <button
          key={deck.id}
          type="button"
          role="option"
          aria-selected={deck.id === selectedId}
          onClick={() => onPick(deck.id)}
          className={cn(
            "flex w-full items-center gap-3 rounded-md p-1.5 text-left transition-colors hover:bg-bg-overlay",
            deck.id === selectedId && "bg-accent-dim",
          )}
        >
          <CommanderArt commanderName={deck.commanderName} className="h-10 w-14 shrink-0" />
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-semibold text-text-1">{deck.commanderName}</p>
            <p className="truncate text-xs text-text-2">
              {deck.deckName ? `${deck.deckName}, ` : ""}bracket {deck.bracket} ({BRACKET_NAMES[deck.bracket]})
            </p>
          </div>
          <ColorIdentity colors={deck.colorIdentity} className="shrink-0" />
        </button>
      ))}
    </div>
  );
}

function GuestCommanderSearch({ onPick }: { onPick: (name: string) => void }) {
  const [query, setQuery] = React.useState("");
  const [results, setResults] = React.useState<ScryfallCard[]>([]);
  const [loading, setLoading] = React.useState(false);

  React.useEffect(() => {
    if (query.trim().length < 2) {
      setResults([]);
      return;
    }
    const timeout = setTimeout(async () => {
      setLoading(true);
      const cards = await searchCommanders(query.trim());
      setResults(cards.slice(0, 8));
      setLoading(false);
    }, 250);
    return () => clearTimeout(timeout);
  }, [query]);

  return (
    <div className="p-2">
      <input
        autoFocus
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        placeholder="Search commanders"
        aria-label="Search commanders"
        className="w-full rounded-md border border-card-border bg-bg-raised px-3 py-2 text-sm text-text-1 placeholder:text-text-3 focus:border-accent-ring focus:outline-none"
      />
      <div className="mt-1.5 max-h-72 overflow-y-auto">
        {loading && <p className="px-2 py-3 text-sm text-text-3">Searching…</p>}
        {!loading && query.trim().length >= 2 && results.length === 0 && (
          <p className="px-2 py-3 text-sm text-text-3">No commanders found</p>
        )}
        {results.map((card) => (
          <button
            key={card.id}
            type="button"
            onClick={() => onPick(card.name)}
            className="flex w-full items-center gap-3 rounded-md p-1.5 text-left transition-colors hover:bg-bg-overlay"
          >
            <CommanderArt commanderName={card.name} className="h-10 w-14 shrink-0" />
            <span className="min-w-0 flex-1 truncate text-sm font-semibold text-text-1">{card.name}</span>
            <ColorIdentity
              colors={(card.color_identity ?? []) as ("W" | "U" | "B" | "R" | "G")[]}
              className="shrink-0"
            />
          </button>
        ))}
      </div>
    </div>
  );
}
