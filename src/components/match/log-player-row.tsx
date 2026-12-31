"use client";

import * as React from "react";
import Link from "next/link";
import { ChevronDown, ChevronUp, Plus, X } from "lucide-react";
import { cn } from "@/lib/utils";
import { CommanderArt } from "@/components/ui/commander-art";
import { ColorIdentity } from "@/components/ui/mana-pip";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { NewDeckSheet } from "@/components/deck/new-deck-sheet";
import { searchCommanders, type ScryfallCard } from "@/lib/scryfall/api";
import { BRACKET_NAMES, BRACKET_OPTIONS } from "@/types";
import type { Bracket, DeckSummary } from "@/types";
import type { BracketSource, ParticipantSlot } from "./match-form-types";

export function slotName(slot: ParticipantSlot): string {
  if (slot.type === "registered")
    return slot.displayName || slot.username || "Player";
  return slot.placeholderName || "Guest";
}

/** The commander shown for a seat: the picked deck's, or a guest's picked card */
export function slotCommander(
  slot: ParticipantSlot,
  decks: DeckSummary[],
): DeckSummary | { commanderName: string } | null {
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
  /** undefined: the deck isn't known; the player picks it when they confirm */
  onSelectDeck: (deckId: string | undefined) => void;
  onSelectGuestCommander: (name: string) => void;
  /** The bracket this seat is logged with when it has no deck */
  bracket: Bracket;
  bracketSource: BracketSource;
  onSelectBracket: (bracket: Bracket) => void;
  /** Your row only: a deck made from the picker, added to your list */
  onDeckCreated?: (deck: DeckSummary) => void;
  /** Formats where the order matters: the seat number, and who it puts you with or against */
  seat?: {
    number: number;
    note: string;
    onUp?: () => void;
    onDown?: () => void;
  };
}

/**
 * One player in the log form: large commander art first, then the player
 * and their deck and bracket pills, then a labeled Won button. Tapping the
 * art or the deck pill opens the commander picker. A pill nobody has set is
 * dashed, and one carried over from the last game is outlined in the accent
 * color, so a default doesn't pass for a choice.
 */
export function LogPlayerRow({
  slot,
  isYou,
  decks,
  onToggleWinner,
  onRemove,
  onSelectDeck,
  onSelectGuestCommander,
  bracket,
  bracketSource,
  onSelectBracket,
  onDeckCreated,
  seat,
}: LogPlayerRowProps) {
  const [pickerOpen, setPickerOpen] = React.useState(false);
  const [newDeckOpen, setNewDeckOpen] = React.useState(false);
  const name = slotName(slot);
  const commander = slotCommander(slot, decks);
  const deck = commander && "id" in commander ? commander : null;
  const isGuest = slot.type === "placeholder";
  const deckValue =
    commander?.commanderName ??
    (isYou ? "Pick your deck" : isGuest ? "Pick a commander" : "Unknown deck");

  return (
    <li
      aria-label={name}
      className={cn(
        // Phones put the pills on a line of their own under the player
        "grid items-center gap-x-3 gap-y-2 py-3",
        seat
          ? "grid-cols-[auto_auto_minmax(0,1fr)_auto] max-sm:gap-x-2"
          : "grid-cols-[auto_minmax(0,1fr)_auto]",
        slot.isWinner && "bg-win-subtle -mx-2 rounded-lg px-2",
      )}
    >
      {seat && (
        <div className="text-text-3 flex w-6 shrink-0 flex-col items-center sm:row-span-2">
          <button
            type="button"
            onClick={seat.onUp}
            disabled={!seat.onUp}
            aria-label={`Move ${name} up a seat`}
            className="hover:text-text-1 rounded p-0.5 disabled:opacity-30"
          >
            <ChevronUp className="h-4 w-4" />
          </button>
          <span className="font-data text-text-2 text-xs">{seat.number}</span>
          <button
            type="button"
            onClick={seat.onDown}
            disabled={!seat.onDown}
            aria-label={`Move ${name} down a seat`}
            className="hover:text-text-1 rounded p-0.5 disabled:opacity-30"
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
              "focus-visible:ring-accent-ring shrink-0 rounded-md sm:row-span-2 focus-visible:ring-2 focus-visible:outline-none",
              slot.isWinner
                ? "ring-win ring-2"
                : isYou
                  ? "ring-accent-fill ring-2"
                  : "ring-card-border ring-1",
            )}
          >
            <CommanderArt
              commanderName={commander?.commanderName ?? null}
              fallbackName={name}
              className={cn("h-[70px] w-24 max-[359px]:w-16 sm:h-[90px] sm:w-32", seat && "max-sm:w-20 max-[359px]:w-16")}
            />
          </button>
        </PopoverTrigger>
        <PopoverContent align="start" collisionPadding={8} className="w-[min(92vw,340px)] p-0">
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
              onNewDeck={
                isYou && onDeckCreated
                  ? () => {
                      setPickerOpen(false);
                      setNewDeckOpen(true);
                    }
                  : undefined
              }
            />
          )}
        </PopoverContent>
      </Popover>

      {isYou && onDeckCreated && (
        <NewDeckSheet
          open={newDeckOpen}
          onOpenChange={setNewDeckOpen}
          onCreated={(created) => {
            onDeckCreated(created);
            onSelectDeck(created.id);
          }}
        />
      )}

      <div className="min-w-0 sm:self-end">
        <div className="flex min-w-0 items-center gap-1.5">
          <span className="text-text-1 truncate font-bold">
            {isYou ? "You" : name}
          </span>
          {isGuest && (
            <span className="border-card-border text-text-2 shrink-0 rounded-[5px] border px-1.5 text-[11px] leading-4">
              Guest
            </span>
          )}
          {deck && deck.colorIdentity.length > 0 && (
            <ColorIdentity colors={deck.colorIdentity} className="shrink-0" />
          )}
        </div>
        {seat && (
          <span className="text-text-3 line-clamp-2 text-xs">
            {seat.note}
          </span>
        )}
      </div>

      <div
        className={cn(
          "col-span-full flex min-w-0 flex-wrap items-center gap-2 sm:col-span-1 sm:row-start-2 sm:self-start",
          seat ? "sm:col-start-3" : "sm:col-start-2",
        )}
      >
        <button
          type="button"
          onClick={() => setPickerOpen(true)}
          aria-label={`${isYou ? "Your" : `${name}'s`} ${isGuest ? "commander" : "deck"}: ${deckValue}. Change`}
          className={cn(
            pillClass,
            !commander
              ? unsetPillClass
              : slot.deckFromLastGame && carriedPillClass,
          )}
        >
          <span className="truncate">{deckValue}</span>
          <ChevronDown className="h-3.5 w-3.5 shrink-0 opacity-70" />
        </button>
        {deck ? (
          // The deck decides its bracket, so there's nothing to pick here
          <span className="text-text-2 px-1 text-sm">
            <span className="font-data text-text-1 mr-1.5 font-semibold">{deck.bracket}</span>
            {BRACKET_NAMES[deck.bracket]}
          </span>
        ) : (
          !isYou && (
            <BracketPicker
              name={name}
              bracket={bracket}
              source={bracketSource}
              onPick={onSelectBracket}
            />
          )
        )}
      </div>

      <div
        className={cn(
          "row-start-1 flex shrink-0 items-center gap-3 sm:row-span-2",
          seat ? "col-start-4" : "col-start-3",
          seat && "max-sm:flex-col-reverse max-sm:gap-1",
        )}
      >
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
          className="text-text-3 hover:bg-bg-overlay hover:text-text-1 shrink-0 rounded-md p-1.5 transition-colors"
        >
          <X className="h-4 w-4" />
        </button>
      </div>
    </li>
  );
}

// ============================================
// Pills
// ============================================

/** Same pill as the pod and format pickers at the top of the form */
const pillClass =
  "border-card-border-hi bg-bg-raised text-text-1 hover:border-text-3 focus-visible:ring-accent-ring inline-flex h-9 max-w-full min-w-0 items-center gap-1.5 rounded-full border pr-3 pl-3.5 text-sm font-semibold transition-colors focus-visible:ring-2 focus-visible:outline-none";

/** Nobody has picked a value yet */
const unsetPillClass =
  "border-accent/70 bg-accent-dim border-dashed hover:border-accent";

/** Filled in from the player's last game, not picked here */
const carriedPillClass = "border-accent/70 hover:border-accent";

// ============================================
// Bracket for a seat with no deck
// ============================================

/**
 * The bracket a seat without a deck is logged with. It's locked with the
 * game, so ratings don't move when the real deck is picked later.
 */
function BracketPicker({
  name,
  bracket,
  source,
  onPick,
}: {
  name: string;
  bracket: Bracket;
  source: BracketSource;
  onPick: (bracket: Bracket) => void;
}) {
  const [open, setOpen] = React.useState(false);
  const set = source !== "default";
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <button
          type="button"
          aria-label={`${name}'s bracket: ${bracket} (${BRACKET_NAMES[bracket]}). Change bracket`}
          className={cn(
            pillClass,
            !set
              ? unsetPillClass
              : source === "last-game" && carriedPillClass,
          )}
        >
          {set ? (
            <span className="truncate">
              <span className="font-data text-text-2 mr-1.5">{bracket}</span>
              {BRACKET_NAMES[bracket]}
            </span>
          ) : (
            "Set bracket"
          )}
          <ChevronDown className="h-3.5 w-3.5 shrink-0 opacity-70" />
        </button>
      </PopoverTrigger>
      <PopoverContent
        align="start"
        aria-label={`${name}'s bracket`}
        collisionPadding={8}
        className="w-[min(92vw,270px)] p-1.5"
      >
        {BRACKET_OPTIONS.map((option) => {
          const active = set && option.value === bracket;
          return (
            <button
              key={option.value}
              type="button"
              aria-pressed={active}
              onClick={() => {
                onPick(option.value);
                setOpen(false);
              }}
              className={cn(
                "flex w-full items-center gap-3 rounded-md p-1.5 text-left transition-colors",
                active ? "bg-accent-dim" : "hover:bg-bg-overlay",
              )}
            >
              <span
                className={cn(
                  "font-data flex h-9 w-9 shrink-0 items-center justify-center rounded-md text-base font-bold",
                  active ? "bg-accent-fill text-white" : "bg-bg-overlay text-text-2",
                )}
              >
                {option.value}
              </span>
              <span className="min-w-0">
                <span className="text-text-1 block text-sm leading-5 font-semibold">{option.label}</span>
                <span className="text-text-2 block text-xs">{option.description}</span>
              </span>
            </button>
          );
        })}
      </PopoverContent>
    </Popover>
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
  onNewDeck,
}: {
  decks: DeckSummary[];
  isYou: boolean;
  name: string;
  selectedId?: string;
  onPick: (deckId: string | undefined) => void;
  onNewDeck?: () => void;
}) {
  // Someone else's deck can stay unknown; they pick it when they confirm.
  const unknownOption = !isYou && (
    <button
      type="button"
      role="option"
      aria-selected={!selectedId}
      onClick={() => onPick(undefined)}
      className={cn(
        "hover:bg-bg-overlay flex w-full items-center gap-3 rounded-md p-1.5 text-left transition-colors",
        !selectedId && "bg-accent-dim",
      )}
    >
      <span className="border-card-border text-text-3 flex h-10 w-14 shrink-0 items-center justify-center rounded-md border border-dashed font-display text-lg font-bold">
        ?
      </span>
      <span className="min-w-0 flex-1">
        <span className="text-text-1 block truncate text-sm font-semibold">Unknown deck</span>
        <span className="text-text-2 block truncate text-xs">{name} picks it when they confirm</span>
      </span>
    </button>
  );
  const newDeckButton = onNewDeck && (
    <button
      type="button"
      onClick={onNewDeck}
      className="text-accent hover:bg-bg-raised flex w-full items-center gap-2 rounded-md px-2.5 py-2 text-left text-sm font-semibold"
    >
      <Plus className="h-4 w-4" />
      New deck
    </button>
  );

  if (decks.length === 0) {
    return (
      <div className="space-y-2 p-4 text-sm">
        <p className="text-text-1 font-semibold">
          {isYou
            ? "You don't have a deck yet"
            : `${name} hasn't added a deck yet`}
        </p>
        {isYou ? (
          (newDeckButton ?? (
            <Link href="/decks/new" className="text-accent hover:underline">
              Make a deck
            </Link>
          ))
        ) : (
          <p className="text-text-2">
            They pick or make one when they confirm the game.
          </p>
        )}
      </div>
    );
  }

  return (
    <div>
      <div
        className="max-h-80 overflow-y-auto p-1.5"
        role="listbox"
        aria-label={`${isYou ? "Your" : `${name}'s`} decks`}
      >
        {unknownOption}
        {decks.map((deck) => (
          <button
            key={deck.id}
            type="button"
            role="option"
            aria-selected={deck.id === selectedId}
            onClick={() => onPick(deck.id)}
            className={cn(
              "hover:bg-bg-overlay flex w-full items-center gap-3 rounded-md p-1.5 text-left transition-colors",
              deck.id === selectedId && "bg-accent-dim",
            )}
          >
            <CommanderArt
              commanderName={deck.commanderName}
              className="h-10 w-14 shrink-0"
            />
            <div className="min-w-0 flex-1">
              <p className="text-text-1 truncate text-sm font-semibold">
                {deck.commanderName}
              </p>
              <p className="text-text-2 truncate text-xs">
                {deck.deckName ? `${deck.deckName}, ` : ""}bracket{" "}
                {deck.bracket} ({BRACKET_NAMES[deck.bracket]})
              </p>
            </div>
            <ColorIdentity colors={deck.colorIdentity} className="shrink-0" />
          </button>
        ))}
      </div>
      {newDeckButton && (
        <div className="border-card-border border-t p-1.5">{newDeckButton}</div>
      )}
    </div>
  );
}

function GuestCommanderSearch({ onPick }: { onPick: (name: string) => void }) {
  const [query, setQuery] = React.useState("");
  const [results, setResults] = React.useState<ScryfallCard[]>([]);
  const [loading, setLoading] = React.useState(false);
  const [failed, setFailed] = React.useState(false);

  React.useEffect(() => {
    setFailed(false);
    if (query.trim().length < 2) {
      setResults([]);
      setLoading(false);
      return;
    }
    // Set before the wait, so "No commanders found" never shows for a name not searched yet
    setLoading(true);
    let stale = false;
    const timeout = setTimeout(async () => {
      try {
        const cards = await searchCommanders(query);
        if (!stale) setResults(cards.slice(0, 8));
      } catch {
        if (stale) return;
        setResults([]);
        setFailed(true);
      }
      if (!stale) setLoading(false);
    }, 250);
    return () => {
      stale = true;
      clearTimeout(timeout);
    };
  }, [query]);

  return (
    <div className="p-2">
      <input
        autoFocus
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        placeholder="Search commanders"
        aria-label="Search commanders"
        className="border-card-border bg-bg-raised text-text-1 placeholder:text-text-3 focus:border-accent-ring w-full rounded-md border px-3 py-2 text-sm focus:outline-none"
      />
      <div className="mt-1.5 max-h-72 overflow-y-auto">
        {loading && results.length === 0 && (
          <p className="text-text-3 px-2 py-3 text-sm">Searching…</p>
        )}
        {failed && (
          <p role="alert" className="text-text-2 px-2 py-3 text-sm">
            Search isn&apos;t working right now. Try again in a moment.
          </p>
        )}
        {!loading && !failed && query.trim().length >= 2 && results.length === 0 && (
          <p className="text-text-3 px-2 py-3 text-sm">No commanders found</p>
        )}
        {results.map((card) => (
          <button
            key={card.id}
            type="button"
            onClick={() => onPick(card.name)}
            className="hover:bg-bg-overlay flex w-full items-center gap-3 rounded-md p-1.5 text-left transition-colors"
          >
            <CommanderArt
              commanderName={card.name}
              className="h-10 w-14 shrink-0"
            />
            <span className="text-text-1 min-w-0 flex-1 truncate text-sm font-semibold">
              {card.name}
            </span>
            <ColorIdentity
              colors={
                (card.color_identity ?? []) as ("W" | "U" | "B" | "R" | "G")[]
              }
              className="shrink-0"
            />
          </button>
        ))}
      </div>
    </div>
  );
}
