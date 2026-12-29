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
 * and their deck and bracket fields, then a labeled Won button. Tapping the
 * art or the deck field opens the commander picker. A field nobody has set
 * here is outlined in the accent color, so a default doesn't pass for a choice.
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
        // Phones put the fields on a line of their own under the player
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
          "col-span-full grid grid-cols-2 gap-2 max-[359px]:grid-cols-1 sm:col-span-1 sm:grid-cols-[minmax(0,1fr)_minmax(0,10rem)] sm:row-start-2 sm:self-start",
          seat ? "sm:col-start-3" : "sm:col-start-2",
        )}
      >
        <button
          type="button"
          onClick={() => setPickerOpen(true)}
          aria-label={`${isYou ? "Your" : `${name}'s`} ${isGuest ? "commander" : "deck"}: ${deckValue}. Change`}
          className={fieldClass(!commander || !!slot.deckFromLastGame)}
        >
          <FieldText
            label={
              isGuest
                ? "Commander"
                : slot.deckFromLastGame
                  ? "Deck, last game"
                  : "Deck"
            }
            value={deckValue}
            unset={!commander || !!slot.deckFromLastGame}
          />
          <ChevronDown className="text-text-2 h-4 w-4 shrink-0" />
        </button>
        {deck ? (
          // The deck decides its bracket, so there's nothing to pick here
          <div className="flex min-w-0 items-center px-2.5 py-1.5">
            <FieldText
              label="Bracket"
              value={`${deck.bracket} ${BRACKET_NAMES[deck.bracket]}`}
            />
          </div>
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
// Fields
// ============================================

/** A dropdown field; `unset` means its value is a default nobody has picked */
function fieldClass(unset: boolean) {
  return cn(
    "bg-bg-raised focus-visible:ring-accent-ring flex w-full min-w-0 items-center justify-between gap-1.5 rounded-lg border px-2.5 py-1.5 text-left transition-colors focus-visible:ring-2 focus-visible:outline-none",
    unset
      ? "border-accent/70 hover:border-accent"
      : "border-card-border-hi hover:border-text-3",
  );
}

function FieldText({
  label,
  value,
  unset,
}: {
  label: string;
  value: string;
  unset?: boolean;
}) {
  return (
    <span className="min-w-0">
      <span
        className={cn(
          "block truncate text-[11px] leading-4",
          unset ? "text-accent" : "text-text-2",
        )}
      >
        {label}
      </span>
      <span className="text-text-1 block truncate text-sm leading-5 font-semibold">
        {value}
      </span>
    </span>
  );
}

// ============================================
// Bracket for a seat with no deck
// ============================================

const BRACKET_LABELS: Record<BracketSource, string> = {
  picked: "Bracket",
  "last-game": "Bracket, last game",
  default: "Set bracket",
};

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
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <button
          type="button"
          aria-label={`${name}'s bracket: ${bracket} (${BRACKET_NAMES[bracket]}). Change bracket`}
          className={fieldClass(source !== "picked")}
        >
          <FieldText
            label={BRACKET_LABELS[source]}
            unset={source !== "picked"}
            value={`${bracket} ${BRACKET_NAMES[bracket]}`}
          />
          <ChevronDown className="text-text-2 h-4 w-4 shrink-0" />
        </button>
      </PopoverTrigger>
      <PopoverContent
        align="start"
        aria-label={`${name}'s bracket`}
        collisionPadding={8}
        className="w-[min(92vw,320px)] p-1.5"
      >
        <p className="text-text-3 px-2 pt-1 pb-1.5 text-xs">
          Counts for this game&apos;s ratings, even once the deck is known
        </p>
        {BRACKET_OPTIONS.map((option) => (
          <button
            key={option.value}
            type="button"
            aria-pressed={option.value === bracket && source === "picked"}
            onClick={() => {
              onPick(option.value);
              setOpen(false);
            }}
            className={cn(
              "hover:bg-bg-overlay flex w-full items-start gap-3 rounded-md px-2 py-1.5 text-left",
              option.value === bracket && "bg-accent-dim",
            )}
          >
            <span className="font-data text-text-2 w-3 shrink-0 text-sm leading-5">
              {option.value}
            </span>
            <span className="min-w-0">
              <span className="text-text-1 block text-sm leading-5 font-semibold">
                {option.label}
              </span>
              <span className="text-text-2 block text-xs">
                {option.description}
              </span>
            </span>
          </button>
        ))}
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
        className="border-card-border bg-bg-raised text-text-1 placeholder:text-text-3 focus:border-accent-ring w-full rounded-md border px-3 py-2 text-sm focus:outline-none"
      />
      <div className="mt-1.5 max-h-72 overflow-y-auto">
        {loading && <p className="text-text-3 px-2 py-3 text-sm">Searching…</p>}
        {!loading && query.trim().length >= 2 && results.length === 0 && (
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
