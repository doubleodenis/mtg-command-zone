"use client";

import * as React from "react";
import { Check, Plus, Search } from "lucide-react";
import { cn } from "@/lib/utils";
import { Avatar } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent } from "@/components/ui/sheet";
import { createClient } from "@/lib/supabase/client";
import { searchProfiles } from "@/lib/supabase/profiles";

/** Someone the logger can add: a registered player or a pod guest */
export type Candidate =
  | {
      kind: "user";
      key: string;
      userId: string;
      username: string;
      displayName: string | null;
      avatarUrl: string | null;
      lastPlayedAt?: string | null;
    }
  | {
      kind: "guest";
      key: string;
      name: string;
      commanderName: string | null;
      lastPlayedAt?: string | null;
    };

/** What the sheet adds: candidates, plus new guests typed by name */
export type AddedPlayer = Candidate | { kind: "new-guest"; key: string; name: string };

interface AddPlayersSheetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  podName: string | null;
  podPlayers: Candidate[];
  friends: Candidate[];
  /** Keys of players already in the game, hidden from the lists */
  seatedKeys: Set<string>;
  /** The logger, offered when they aren't seated */
  self: Candidate | null;
  /** Seats left before the format's maximum; null for no limit */
  seatsLeft: number | null;
  onAdd: (players: AddedPlayer[]) => void;
}

function candidateName(c: AddedPlayer): string {
  if (c.kind === "user") return c.displayName || c.username;
  return c.name;
}

function lastPlayedLabel(iso?: string | null): string | null {
  if (!iso) return null;
  const days = Math.floor((Date.now() - new Date(iso).getTime()) / 86_400_000);
  if (days <= 0) return "Played today";
  if (days === 1) return "Played yesterday";
  if (days < 7) return `Played ${days} days ago`;
  if (days < 14) return "Played last week";
  return `Played ${new Date(iso).toLocaleDateString("en-US", { month: "short", day: "numeric" })}`;
}

/**
 * Add players to a game: search, Pod and Friends tabs sorted by who you
 * played most recently, tap several, then add them all at once. A name
 * with no match can be added as a guest.
 */
export function AddPlayersSheet({
  open,
  onOpenChange,
  podName,
  podPlayers,
  friends,
  seatedKeys,
  self,
  seatsLeft,
  onAdd,
}: AddPlayersSheetProps) {
  const [tab, setTab] = React.useState<"pod" | "friends">(podPlayers.length > 0 ? "pod" : "friends");
  const [query, setQuery] = React.useState("");
  const [picked, setPicked] = React.useState<AddedPlayer[]>([]);
  const [everyone, setEveryone] = React.useState<Candidate[]>([]);

  // Start fresh each time the sheet opens.
  React.useEffect(() => {
    if (open) {
      setQuery("");
      setPicked([]);
      setTab(podPlayers.length > 0 ? "pod" : "friends");
    }
  }, [open, podPlayers.length]);

  // Typing two letters also searches every player by username.
  React.useEffect(() => {
    const q = query.trim();
    if (q.length < 2) {
      setEveryone([]);
      return;
    }
    let cancelled = false;
    const timeout = setTimeout(async () => {
      const result = await searchProfiles(createClient(), q, 8);
      if (cancelled || !result.success) return;
      setEveryone(
        result.data.map((p) => ({
          kind: "user" as const,
          key: `user:${p.id}`,
          userId: p.id,
          username: p.username,
          displayName: p.displayName,
          avatarUrl: p.avatarUrl,
        })),
      );
    }, 250);
    return () => {
      cancelled = true;
      clearTimeout(timeout);
    };
  }, [query]);

  const q = query.trim().toLowerCase();
  const matches = (c: Candidate) =>
    !q ||
    candidateName(c).toLowerCase().includes(q) ||
    (c.kind === "user" && c.username.toLowerCase().includes(q));
  const available = (c: Candidate) => !seatedKeys.has(c.key);
  const byRecent = (a: Candidate, b: Candidate) =>
    (b.lastPlayedAt ?? "").localeCompare(a.lastPlayedAt ?? "") ||
    candidateName(a).localeCompare(candidateName(b));

  const source = tab === "pod" ? podPlayers : friends;
  const listed = source.filter(available).filter(matches).sort(byRecent);
  const listedKeys = new Set(listed.map((c) => c.key));
  const others = everyone.filter(
    (c) => available(c) && !listedKeys.has(c.key) && c.key !== self?.key,
  );

  const allNames = [...podPlayers, ...friends, ...everyone].map((c) => candidateName(c).toLowerCase());
  const canAddGuest =
    q.length > 0 &&
    !allNames.includes(q) &&
    !picked.some((p) => candidateName(p).toLowerCase() === q);

  const isPicked = (key: string) => picked.some((p) => p.key === key);
  const full = seatsLeft !== null && picked.length >= seatsLeft;

  const toggle = (c: AddedPlayer) => {
    setPicked((prev) =>
      prev.some((p) => p.key === c.key)
        ? prev.filter((p) => p.key !== c.key)
        : full
          ? prev
          : [...prev, c],
    );
  };

  const addGuest = (typed: string = query) => {
    const name = typed.trim();
    if (!name) return;
    toggle({ kind: "new-guest", key: `new-guest:${name.toLowerCase()}`, name });
    setQuery("");
    setGuestName("");
    setGuestOpen(false);
  };

  // "New guest" opens its own name field, so adding someone without an
  // account doesn't depend on knowing that typing a name in search works.
  const [guestOpen, setGuestOpen] = React.useState(false);
  const [guestName, setGuestName] = React.useState("");
  const guestTaken =
    guestName.trim().length > 0 &&
    (allNames.includes(guestName.trim().toLowerCase()) ||
      picked.some((p) => candidateName(p).toLowerCase() === guestName.trim().toLowerCase()));

  const submit = () => {
    onAdd(picked);
    onOpenChange(false);
  };

  const showSelf = self && available(self) && matches(self);

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent
        title="Add players"
        footer={
          <Button type="button" className="w-full" disabled={picked.length === 0} onClick={submit}>
            {picked.length === 0
              ? "Add players"
              : `Add ${picked.length} ${picked.length === 1 ? "player" : "players"}`}
          </Button>
        }
      >
        <div className="sticky top-0 z-10 space-y-2 bg-card pb-2">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-text-3" />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  if (canAddGuest) addGuest();
                }
              }}
              placeholder="Search players"
              aria-label="Search players"
              className="w-full rounded-lg border border-card-border bg-bg-raised py-2.5 pl-9 pr-3 text-sm text-text-1 placeholder:text-text-3 focus:border-accent-ring focus:outline-none"
            />
          </div>
          <div role="tablist" aria-label="Players from" className="flex gap-0.5 rounded-lg border border-card-border bg-bg-raised p-[3px]">
            {(["pod", "friends"] as const).map((t) => (
              <button
                key={t}
                type="button"
                role="tab"
                aria-selected={tab === t}
                onClick={() => setTab(t)}
                className={cn(
                  "flex-1 rounded-md py-1.5 text-sm transition-colors",
                  tab === t ? "bg-card-raised font-semibold text-text-1" : "text-text-2 hover:text-text-1",
                )}
              >
                {t === "pod" ? "Pod" : "Friends"}
              </button>
            ))}
          </div>
          {picked.length > 0 && (
            <div className="flex flex-wrap gap-1.5">
              {picked.map((p) => (
                <button
                  key={p.key}
                  type="button"
                  onClick={() => toggle(p)}
                  className="inline-flex items-center gap-1 rounded-full border border-accent-ring bg-accent-dim px-2.5 py-0.5 text-xs font-medium text-text-1"
                  aria-label={`Remove ${candidateName(p)} from selection`}
                >
                  {candidateName(p)}
                  <span aria-hidden className="text-text-2">×</span>
                </button>
              ))}
            </div>
          )}
        </div>

        <div className="border-b border-card-border pb-2">
          {guestOpen ? (
            <form
              className="flex items-center gap-2"
              onSubmit={(e) => {
                e.preventDefault();
                if (!guestTaken) addGuest(guestName);
              }}
            >
              <input
                autoFocus
                value={guestName}
                onChange={(e) => setGuestName(e.target.value)}
                placeholder="Guest's name"
                aria-label="Guest's name"
                maxLength={60}
                className="min-w-0 flex-1 rounded-lg border border-card-border bg-bg-raised px-3 py-2 text-sm text-text-1 placeholder:text-text-3 focus:border-accent-ring focus:outline-none"
              />
              <Button type="submit" size="sm" variant="secondary" disabled={!guestName.trim() || guestTaken || full}>
                Add guest
              </Button>
            </form>
          ) : (
            <button
              type="button"
              onClick={() => setGuestOpen(true)}
              disabled={full}
              className="flex w-full items-center gap-3 py-2 text-left disabled:opacity-50"
            >
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-dashed border-accent-ring text-accent">
                <Plus className="h-4 w-4" />
              </span>
              <span className="text-sm font-semibold text-text-1">New guest</span>
              <span className="text-xs text-text-3">No account needed</span>
            </button>
          )}
          {guestTaken && (
            <p className="pt-1 text-xs text-text-3">That name is already in the list. Pick them above.</p>
          )}
        </div>

        <ul aria-label="Players to add" className="divide-y divide-card-border">
          {showSelf && (
            <CandidateRow
              candidate={self}
              label="You"
              sub="Add yourself"
              picked={isPicked(self.key)}
              disabled={full && !isPicked(self.key)}
              onToggle={() => toggle(self)}
            />
          )}
          {listed.map((c) => (
            <CandidateRow
              key={c.key}
              candidate={c}
              picked={isPicked(c.key)}
              disabled={full && !isPicked(c.key)}
              onToggle={() => toggle(c)}
            />
          ))}
          {others.map((c) => (
            <CandidateRow
              key={c.key}
              candidate={c}
              picked={isPicked(c.key)}
              disabled={full && !isPicked(c.key)}
              onToggle={() => toggle(c)}
            />
          ))}
          {canAddGuest && (
            <li>
              <button
                type="button"
                onClick={() => addGuest()}
                disabled={full}
                className="flex w-full items-center gap-3 py-2.5 text-left disabled:opacity-50"
              >
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-dashed border-card-border-hi text-text-2">
                  <Plus className="h-4 w-4" />
                </span>
                <span className="text-sm text-text-1">
                  Add &ldquo;{query.trim()}&rdquo; as a guest
                </span>
              </button>
            </li>
          )}
          {listed.length === 0 && others.length === 0 && !canAddGuest && !showSelf && (
            <li className="py-6 text-center text-sm text-text-3">
              {tab === "pod"
                ? `Everyone in ${podName ?? "this pod"} is already in the game. Type a name to add a guest.`
                : "No friends to add. Search by username, or type a name to add a guest."}
            </li>
          )}
        </ul>
        {full && (
          <p className="pt-2 text-xs text-text-3">That fills every seat for this format.</p>
        )}
      </SheetContent>
    </Sheet>
  );
}

function CandidateRow({
  candidate,
  label,
  sub,
  picked,
  disabled,
  onToggle,
}: {
  candidate: Candidate;
  label?: string;
  sub?: string;
  picked: boolean;
  disabled: boolean;
  onToggle: () => void;
}) {
  const name = label ?? candidateName(candidate);
  const subline =
    sub ??
    (candidate.kind === "guest"
      ? (lastPlayedLabel(candidate.lastPlayedAt) ?? candidate.commanderName ?? "Guest")
      : (lastPlayedLabel(candidate.lastPlayedAt) ?? `@${candidate.username}`));

  return (
    <li>
      <button
        type="button"
        role="checkbox"
        aria-checked={picked}
        onClick={onToggle}
        disabled={disabled}
        className="flex w-full items-center gap-3 py-2.5 text-left disabled:opacity-50"
      >
        <span
          className={cn(
            "flex h-[18px] w-[18px] shrink-0 items-center justify-center rounded-[5px] border transition-colors",
            picked ? "border-accent-fill bg-accent-fill text-white" : "border-card-border-hi",
          )}
        >
          {picked && <Check className="h-3 w-3" strokeWidth={3} />}
        </span>
        <Avatar
          src={candidate.kind === "user" ? candidate.avatarUrl : null}
          fallback={name}
          size="sm"
        />
        <span className="min-w-0 flex-1">
          <span className="flex items-center gap-1.5">
            <span className="truncate text-sm font-semibold text-text-1">{name}</span>
            {candidate.kind === "guest" && (
              <span className="shrink-0 rounded-[5px] border border-card-border px-1.5 text-[11px] leading-4 text-text-2">
                Guest
              </span>
            )}
          </span>
          <span className="block truncate text-xs text-text-2">{subline}</span>
        </span>
      </button>
    </li>
  );
}
