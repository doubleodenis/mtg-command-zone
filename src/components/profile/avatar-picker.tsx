"use client";

import * as React from "react";
import { Search, Upload, X } from "lucide-react";
import { Avatar } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { CommanderArt } from "@/components/ui/commander-art";
import { Input } from "@/components/ui/input";
import { Sheet, SheetContent } from "@/components/ui/sheet";
import { avatarCommander, commanderAvatar } from "@/lib/avatar";
import { cropPhoto } from "@/lib/crop-photo";
import { searchCommanders } from "@/lib/scryfall/api";
import { removeUnusedAvatars, uploadAvatar } from "@/lib/supabase/avatars";
import { createClient } from "@/lib/supabase/client";
import { cn } from "@/lib/utils";

const POPULAR_COMMANDERS = [
  "Atraxa, Praetors' Voice",
  "Edgar Markov",
  "Krenko, Mob Boss",
  "The Ur-Dragon",
  "Yuriko, the Tiger's Shadow",
  "Kaalia of the Vast",
  "Muldrotha, the Gravetide",
  "Meren of Clan Nel Toth",
  "Sheoldred, the Apocalypse",
];

export interface AvatarPickerProps {
  userId: string;
  /** Initials when there is no picture */
  name: string;
  /** The picked avatar, in the form the profile stores */
  value: string | null;
  onChange: (value: string | null) => void;
  /** What the profile has now, kept until the new pick is saved */
  saved: string | null;
  /** The Discord or Google photo on the account */
  provider: { name: string; photo: string } | null;
  /** Commanders from the player's own decks, offered first */
  deckCommanders?: string[];
  disabled?: boolean;
}

/**
 * Pick a commander's art, upload a photo, or use the one from Discord or
 * Google. Uploads are cropped and shrunk in the browser first.
 */
export function AvatarPicker({
  userId,
  name,
  value,
  onChange,
  saved,
  provider,
  deckCommanders = [],
  disabled,
}: AvatarPickerProps) {
  const [sheetOpen, setSheetOpen] = React.useState(false);
  const [uploading, setUploading] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const fileRef = React.useRef<HTMLInputElement>(null);

  const upload = async (file: File) => {
    setUploading(true);
    setError(null);
    try {
      const image = await cropPhoto(file);
      const supabase = createClient();
      await removeUnusedAvatars(supabase, userId, [saved]);
      const result = await uploadAvatar(supabase, userId, image);
      if (result.success) onChange(result.data);
      else setError("Couldn't upload that photo. Try again.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Couldn't upload that photo. Try again.");
    } finally {
      setUploading(false);
    }
  };

  const busy = disabled || uploading;

  return (
    <div role="group" aria-label="Avatar" className="space-y-2">
      <div className="flex items-center gap-4">
        <Avatar src={value} fallback={name || "?"} size="xl" className="ring-2 ring-accent/40" />
        <div className="flex min-w-0 flex-1 flex-wrap gap-2">
          <Button variant="secondary" size="sm" type="button" disabled={busy} onClick={() => setSheetOpen(true)}>
            Pick a commander
          </Button>
          <Button variant="secondary" size="sm" type="button" disabled={busy} onClick={() => fileRef.current?.click()}>
            <Upload className="h-3.5 w-3.5" />
            {uploading ? "Uploading..." : "Upload photo"}
          </Button>
          {provider && value !== provider.photo && (
            <Button
              variant="secondary"
              size="sm"
              type="button"
              disabled={busy}
              onClick={() => onChange(provider.photo)}
            >
              Use {provider.name} photo
            </Button>
          )}
          {value && (
            <Button variant="ghost" size="sm" type="button" disabled={busy} onClick={() => onChange(null)}>
              <X className="h-3.5 w-3.5" />
              Remove
            </Button>
          )}
          <input
            ref={fileRef}
            type="file"
            accept="image/*"
            aria-label="Upload photo"
            className="hidden"
            onChange={(e) => {
              const file = e.target.files?.[0];
              // Lets the same file be picked again after an error
              e.target.value = "";
              if (file) void upload(file);
            }}
          />
        </div>
      </div>
      {error && (
        <p role="alert" className="text-sm text-loss">
          {error}
        </p>
      )}
      <Sheet open={sheetOpen} onOpenChange={setSheetOpen}>
        <SheetContent title="Pick a commander">
          <CommanderGrid
            selected={avatarCommander(value)}
            deckCommanders={deckCommanders}
            onPick={(commander) => {
              onChange(commanderAvatar(commander));
              setSheetOpen(false);
            }}
          />
        </SheetContent>
      </Sheet>
    </div>
  );
}

function CommanderGrid({
  selected,
  deckCommanders,
  onPick,
}: {
  selected: string | null;
  deckCommanders: string[];
  onPick: (commander: string) => void;
}) {
  const [query, setQuery] = React.useState("");
  const [results, setResults] = React.useState<{ query: string; names: string[] } | null>(null);
  const term = query.trim();
  const searching = term.length >= 2;

  React.useEffect(() => {
    if (!searching) return;
    let stale = false;
    const timer = setTimeout(async () => {
      const cards = await searchCommanders(term);
      if (!stale) setResults({ query: term, names: cards.slice(0, 18).map((card) => card.name) });
    }, 300);
    return () => {
      stale = true;
      clearTimeout(timer);
    };
  }, [searching, term]);

  const decks = [...new Set(deckCommanders)];
  const found = results?.query === term ? results.names : null;

  return (
    <div className="space-y-4">
      <div className="relative">
        <Search aria-hidden className="absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-text-3" />
        <Input
          type="search"
          aria-label="Search commanders"
          placeholder="Search commanders"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          className="pl-9"
        />
      </div>
      {searching ? (
        found === null ? (
          <p className="text-sm text-text-2">Searching...</p>
        ) : found.length === 0 ? (
          <p className="text-sm text-text-2">No commander matches “{term}”.</p>
        ) : (
          <CommanderTilesToPick label="Search results" names={found} selected={selected} onPick={onPick} />
        )
      ) : (
        <>
          {decks.length > 0 && (
            <CommanderTilesToPick label="Your decks" showLabel names={decks} selected={selected} onPick={onPick} />
          )}
          <CommanderTilesToPick
            label="Popular"
            showLabel
            names={POPULAR_COMMANDERS.filter((commander) => !decks.includes(commander))}
            selected={selected}
            onPick={onPick}
          />
        </>
      )}
    </div>
  );
}

function CommanderTilesToPick({
  label,
  showLabel,
  names,
  selected,
  onPick,
}: {
  label: string;
  showLabel?: boolean;
  names: string[];
  selected: string | null;
  onPick: (commander: string) => void;
}) {
  return (
    <section aria-label={label} className="space-y-2">
      {showLabel && <h3 className="text-sm font-semibold text-text-2">{label}</h3>}
      <div className="grid grid-cols-3 items-start gap-2">
        {names.map((commander) => (
          <button
            key={commander}
            type="button"
            onClick={() => onPick(commander)}
            aria-pressed={commander === selected}
            className="group cursor-pointer rounded-md text-left outline-none focus-visible:ring-2 focus-visible:ring-accent-ring"
          >
            <CommanderArt
              commanderName={commander}
              className={cn(
                "aspect-square border-2 border-transparent transition-colors group-hover:border-card-border-hi",
                commander === selected && "border-accent",
              )}
            />
            <span className="mt-1 line-clamp-2 text-xs text-text-2 group-hover:text-text-1">{commander}</span>
          </button>
        ))}
      </div>
    </section>
  );
}
