"use client";

import * as React from "react";
import { Loader2, Search, Upload, type LucideIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { CommanderArt } from "@/components/ui/commander-art";
import { Input } from "@/components/ui/input";
import { Sheet, SheetContent } from "@/components/ui/sheet";
import { Skeleton } from "@/components/ui/skeleton";
import { avatarCommander, commanderAvatar, resolveAvatarSrc } from "@/lib/avatar";
import { cropPhoto } from "@/lib/crop-photo";
import { buildCommanderImageUrl, searchCommanders } from "@/lib/scryfall/api";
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

/** Commanders, the account photo, "Search" and "Upload" fill two rows of four. */
const TILES = 8;

/**
 * Pick a commander's art, upload a photo, or use the one from Discord or
 * Google. The usual picks are one tap; Search opens every commander. Uploads
 * are cropped and shrunk in the browser first.
 */
export function AvatarPicker({
  userId,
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

  const pick = (avatar: string | null) => {
    setError(null);
    onChange(avatar);
  };

  const upload = async (file: File) => {
    setUploading(true);
    setError(null);
    try {
      const image = await cropPhoto(file);
      const supabase = createClient();
      await removeUnusedAvatars(supabase, userId, [saved]);
      const result = await uploadAvatar(supabase, userId, image);
      if (result.success) {
        await preload(resolveAvatarSrc(result.data));
        onChange(result.data);
      } else setError("Couldn't upload that photo. Try again.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Couldn't upload that photo. Try again.");
    } finally {
      setUploading(false);
    }
  };

  const busy = disabled || uploading;
  const commanders = [...new Set([...deckCommanders, ...POPULAR_COMMANDERS])].slice(0, TILES - (provider ? 3 : 2));
  const picked = avatarCommander(value);
  const searched = picked && !commanders.includes(picked) ? picked : null;
  const uploaded = value && !picked && value !== provider?.photo ? resolveAvatarSrc(value) : null;

  return (
    <div role="group" aria-label="Avatar">
      <div className="mb-1 flex h-7 items-center justify-between">
        <span aria-hidden className="text-sm font-semibold text-text-1">
          Avatar
        </span>
        {value && (
          <Button
            variant="ghost"
            size="sm"
            type="button"
            className="-mr-2 h-7 px-2"
            disabled={busy}
            onClick={() => pick(null)}
          >
            Remove
          </Button>
        )}
      </div>
      <div className="grid grid-cols-4 gap-2">
        {provider && (
          <Tile
            label={`${provider.name} photo`}
            image={provider.photo}
            selected={value === provider.photo}
            disabled={busy}
            onClick={() => pick(provider.photo)}
          />
        )}
        {commanders.map((commander) => (
          <Tile
            key={commander}
            label={commander}
            image={buildCommanderImageUrl(commander, "art_crop")}
            selected={commander === picked}
            disabled={busy}
            onClick={() => pick(commanderAvatar(commander))}
          />
        ))}
        <Tile
          label="Search"
          icon={Search}
          image={searched && buildCommanderImageUrl(searched, "art_crop")}
          selected={!!searched}
          disabled={busy}
          onClick={() => setSheetOpen(true)}
        />
        <Tile
          label={uploading ? "Uploading" : "Upload"}
          icon={uploading ? Loader2 : Upload}
          spin={uploading}
          image={uploaded}
          selected={!!uploaded}
          disabled={busy}
          onClick={() => fileRef.current?.click()}
        />
      </div>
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
      {error && (
        <p role="alert" className="mt-2 text-sm text-loss">
          {error}
        </p>
      )}
      <Sheet open={sheetOpen} onOpenChange={setSheetOpen}>
        <SheetContent
          title="Pick a commander"
          onOpenAutoFocus={(e) => {
            // They tapped Search, so start in the search box, not on Close
            e.preventDefault();
            (e.currentTarget as HTMLElement).querySelector<HTMLInputElement>("input[type=search]")?.focus();
          }}
        >
          <CommanderGrid
            selected={picked}
            deckCommanders={deckCommanders}
            onPick={(commander) => {
              pick(commanderAvatar(commander));
              setSheetOpen(false);
            }}
          />
        </SheetContent>
      </Sheet>
    </div>
  );
}

/** Waits for a picture, so it fades in whole. A failed load isn't an error here. */
async function preload(src: string | null) {
  if (!src) return;
  const image = new Image();
  image.src = src;
  await image.decode().catch(() => {});
}

const neverChanges = () => () => {};

/** One square choice: a picture, or an icon and label over the pick it holds. */
function Tile({
  label,
  image,
  icon: Icon,
  spin,
  selected,
  disabled,
  onClick,
}: {
  label: string;
  image?: string | null;
  icon?: LucideIcon;
  spin?: boolean;
  selected: boolean;
  disabled?: boolean;
  onClick: () => void;
}) {
  // The pictures wait for the page's own scripts, so the form works right away
  const hydrated = React.useSyncExternalStore(neverChanges, () => true, () => false);

  return (
    <button
      type="button"
      aria-label={label}
      aria-pressed={selected}
      title={Icon ? undefined : label}
      disabled={disabled}
      onClick={onClick}
      className={cn(
        "relative aspect-square cursor-pointer overflow-hidden rounded-md border border-card-border bg-bg-overlay outline-none",
        "transition-[scale,border-color,box-shadow,opacity] duration-150 ease-[cubic-bezier(0.23,1,0.32,1)] active:scale-[0.97]",
        "hover:border-text-3 focus-visible:ring-2 focus-visible:ring-text-1 focus-visible:ring-offset-2 focus-visible:ring-offset-card",
        "disabled:cursor-not-allowed disabled:opacity-50",
        selected && "border-accent ring-2 ring-accent hover:border-accent",
      )}
    >
      {image && hydrated && (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={image}
          alt=""
          referrerPolicy="no-referrer"
          className={cn("absolute inset-0 h-full w-full object-cover", Icon && "opacity-40")}
        />
      )}
      {Icon && (
        <span className="relative flex h-full flex-col items-center justify-center gap-1 text-sm font-semibold text-text-1">
          <Icon aria-hidden className={cn("h-5 w-5", spin && "animate-spin")} />
          {label}
        </span>
      )}
    </button>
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
  const [results, setResults] = React.useState<{ query: string; names: string[]; failed?: boolean } | null>(null);
  const term = query.trim();
  const searching = term.length >= 2;

  React.useEffect(() => {
    if (!searching) return;
    let stale = false;
    const timer = setTimeout(async () => {
      try {
        const cards = await searchCommanders(term);
        if (!stale) setResults({ query: term, names: cards.slice(0, 18).map((card) => card.name) });
      } catch {
        if (!stale) setResults({ query: term, names: [], failed: true });
      }
    }, 300);
    return () => {
      stale = true;
      clearTimeout(timer);
    };
  }, [searching, term]);

  const decks = [...new Set(deckCommanders)];
  const loading = results?.query !== term;

  return (
    // The top padding keeps the search box's focus ring from being clipped
    <div className="space-y-4 pt-1">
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
        results === null ? (
          <div role="status" aria-label="Searching" className="grid grid-cols-3 gap-2">
            {Array.from({ length: 9 }, (_, i) => (
              <Skeleton key={i} className="aspect-square rounded-md" />
            ))}
          </div>
        ) : results.names.length === 0 && !loading ? (
          <p className="text-sm text-text-2">
            {results.failed
              ? "Search isn't working right now. Try again in a moment."
              : `No commander matches “${term}”.`}
          </p>
        ) : (
          // The last results stay, dimmed, until the next ones arrive
          <div className={cn("transition-opacity duration-150", loading && "opacity-50")}>
            <CommanderTilesToPick label="Search results" names={results.names} selected={selected} onPick={onPick} />
          </div>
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
            className="group cursor-pointer rounded-md text-left outline-none transition-[scale] duration-150 ease-[cubic-bezier(0.23,1,0.32,1)] focus-visible:ring-2 focus-visible:ring-text-1 active:scale-[0.97]"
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
