"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { Check, ChevronDown, Plus } from "lucide-react";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { DateTimePicker } from "@/components/ui/date-time-picker";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { createClient } from "@/lib/supabase/client";
import { getFriends } from "@/lib/supabase/profiles";
import { getPodPlayers, getPodRecentPlay, type PodRecentPlay } from "@/lib/supabase/pod-players";
import { logMatch } from "@/app/actions/match";
import { formatShort } from "@/lib/format-label";
import { getPentagramEnemies, getResultError, getTeamId, getTeamSize } from "@/types/format";
import type { FormatSummary, FormatSlug, MatchData } from "@/types/format";
import { DEFAULT_BRACKET } from "@/types";
import type { Bracket, DeckSummary, ParticipantInput, ColorIdentity, PodPlayer } from "@/types";

import { CommanderArt } from "@/components/ui/commander-art";
import { LogPlayerRow, slotCommander, slotName } from "./log-player-row";
import { PentagramTable } from "./pentagram-table";
import { AddPlayersSheet, type AddedPlayer, type Candidate } from "./add-players-sheet";
import type { BracketSource, ParticipantSlot, PodOption, SearchResult } from "./match-form-types";

// ============================================
// Helpers
// ============================================

function formatLabel(format: FormatSummary): string {
  return formatShort(format.slug, format.name);
}

function formatPlayers(format: FormatSummary): string {
  if (format.slug === "pentagram") return "5 players in seat order";
  if (format.slug === "2hd") return `Teams of 2, ${format.minPlayers} to ${format.maxPlayers} players`;
  if (format.maxPlayers && format.maxPlayers === format.minPlayers) return `${format.minPlayers} players`;
  if (format.maxPlayers) return `${format.minPlayers} to ${format.maxPlayers} players`;
  return `${format.minPlayers} or more players`;
}

function whenLabel(iso: string): string {
  const date = new Date(iso);
  const now = new Date();
  const time = date.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" });
  const sameDay = date.toDateString() === now.toDateString();
  const yesterday = new Date(now.getTime() - 86_400_000).toDateString() === date.toDateString();
  if (sameDay) return `Today, ${time}`;
  if (yesterday) return `Yesterday, ${time}`;
  return `${date.toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" })}, ${time}`;
}

function teamFor(format: FormatSummary | null, index: number): string | undefined {
  return (format && getTeamId(format.slug, index)) ?? undefined;
}

function winnerIndexes(slots: ParticipantSlot[]): number[] {
  return slots.flatMap((p, i) => (p.isWinner ? [i] : []));
}

/**
 * After the seats change, a result can stop making sense: a winning team
 * split up, or two winners now sitting as enemies. Then it's picked again.
 */
function settleWinners(format: FormatSummary | null, slots: ParticipantSlot[]): ParticipantSlot[] {
  if (!format || !getResultError(format.slug, slots.length, winnerIndexes(slots))) return slots;
  return slots.map((p) => ({ ...p, isWinner: false }));
}

function slotKey(slot: ParticipantSlot): string {
  return slot.type === "registered"
    ? `user:${slot.userId}`
    : `guest:${(slot.placeholderName ?? "").trim().toLowerCase()}`;
}

// ============================================
// Main Component
// ============================================

interface MatchFormProps {
  formats: FormatSummary[];
  currentUserId: string;
  currentUserDecks: DeckSummary[];
  currentUser?: SearchResult;
  /** Pods the user can log games in */
  pods: PodOption[];
  /** The pod the form opens on */
  defaultPodId: string;
  className?: string;
}

/**
 * Log a game on one screen: pod and format as pills, the players with
 * their commander art and a Won button each, then save. Players are added
 * from a sheet (bottom sheet on phones, side panel on desktop).
 */
export function MatchForm({
  formats,
  currentUserId,
  currentUserDecks,
  currentUser,
  pods,
  defaultPodId,
  className,
}: MatchFormProps) {
  const router = useRouter();
  const [isSubmitting, setIsSubmitting] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  const [selectedPodId, setSelectedPodId] = React.useState(defaultPodId);
  const selectedPod = pods.find((pod) => pod.id === selectedPodId) ?? null;

  const defaultFormat = formats.find((f) => f.slug === "ffa") ?? formats[0] ?? null;
  const [selectedFormat, setSelectedFormat] = React.useState<FormatSummary | null>(defaultFormat);
  // Once the logger picks a format, a pod's last format no longer replaces it.
  const formatTouched = React.useRef(false);
  const [formatMenuOpen, setFormatMenuOpen] = React.useState(false);
  const [podMenuOpen, setPodMenuOpen] = React.useState(false);

  const [playedAt, setPlayedAt] = React.useState(() => new Date().toISOString());
  const [editingDate, setEditingDate] = React.useState(false);
  const [notes, setNotes] = React.useState("");
  const [showNotes, setShowNotes] = React.useState(false);
  const [addOpen, setAddOpen] = React.useState(false);

  // Decks per registered player
  const [userDecks, setUserDecks] = React.useState<Record<string, DeckSummary[]>>({
    [currentUserId]: currentUserDecks,
  });

  const [friends, setFriends] = React.useState<SearchResult[]>([]);
  const [podPlayersCache, setPodPlayersCache] = React.useState<Record<string, PodPlayer[]>>({});
  const [recentCache, setRecentCache] = React.useState<Record<string, PodRecentPlay>>({});
  const recent = recentCache[selectedPodId] ?? null;

  // You start in the game, with the deck you used last in this pod.
  const [participants, setParticipants] = React.useState<ParticipantSlot[]>(() => [
    {
      type: "registered",
      userId: currentUserId,
      username: currentUser?.username,
      displayName: currentUser?.displayName ?? undefined,
      avatarUrl: currentUser?.avatarUrl ?? undefined,
      deckId: currentUserDecks.length === 1 ? currentUserDecks[0].id : undefined,
      isWinner: false,
    },
  ]);

  // Friends, fetched once
  React.useEffect(() => {
    let cancelled = false;
    (async () => {
      const result = await getFriends(createClient(), currentUserId);
      if (cancelled || !result.success) return;
      setFriends(
        result.data.map((f) => ({
          id: f.id,
          username: f.username,
          displayName: f.displayName,
          avatarUrl: f.avatarUrl,
          isFriend: true,
        })),
      );
    })();
    return () => {
      cancelled = true;
    };
  }, [currentUserId]);

  // The pod's players and recent games, cached per pod
  React.useEffect(() => {
    if (selectedPodId === "personal") return;
    let cancelled = false;
    (async () => {
      const supabase = createClient();
      const [players, recentPlay] = await Promise.all([
        selectedPodId in podPlayersCache ? null : getPodPlayers(supabase, selectedPodId),
        selectedPodId in recentCache ? null : getPodRecentPlay(supabase, selectedPodId),
      ]);
      if (cancelled) return;
      if (players?.success) setPodPlayersCache((prev) => ({ ...prev, [selectedPodId]: players.data }));
      if (recentPlay?.success) setRecentCache((prev) => ({ ...prev, [selectedPodId]: recentPlay.data }));
    })();
    return () => {
      cancelled = true;
    };
  }, [selectedPodId, podPlayersCache, recentCache]);

  // Preset the format to the one this pod played last.
  React.useEffect(() => {
    if (formatTouched.current || !recent?.lastFormatId) return;
    const last = formats.find((f) => f.id === recent.lastFormatId);
    if (last) setSelectedFormat(last);
  }, [recent, formats]);

  // Default each registered player to the deck they used last in this pod.
  React.useEffect(() => {
    if (!recent) return;
    setParticipants((prev) =>
      prev.map((p) => {
        if (p.type !== "registered" || p.deckId || !p.userId) return p;
        const deckId = recent.lastDeckByUser[p.userId];
        const owned = userDecks[p.userId]?.some((d) => d.id === deckId);
        return deckId && owned ? { ...p, deckId, deckFromLastGame: true } : p;
      }),
    );
  }, [recent, userDecks]);

  const fetchDecksForUser = React.useCallback(
    async (userId: string): Promise<DeckSummary[]> => {
      if (userDecks[userId]) return userDecks[userId];
      const { data } = await createClient()
        .from("decks")
        .select("id, deck_name, commander_name, partner_name, color_identity, bracket")
        .eq("owner_id", userId)
        .eq("is_active", true);
      const decks: DeckSummary[] = (data ?? []).map((d) => ({
        id: d.id,
        deckName: d.deck_name,
        commanderName: d.commander_name,
        partnerName: d.partner_name,
        colorIdentity: d.color_identity as ColorIdentity,
        bracket: d.bracket as Bracket,
      }));
      setUserDecks((prev) => ({ ...prev, [userId]: decks }));
      return decks;
    },
    [userDecks],
  );

  // ----------------------------------------
  // Candidates for the add-players sheet
  // ----------------------------------------

  const podPlayers = React.useMemo(() => podPlayersCache[selectedPodId] ?? [], [podPlayersCache, selectedPodId]);

  const podCandidates = React.useMemo<Candidate[]>(
    () =>
      podPlayers
        .filter((pp) => pp.userId !== currentUserId)
        .filter((pp) => pp.profile || (!pp.userId && !pp.claimedAt))
        .map((pp) =>
          pp.profile
            ? {
                kind: "user" as const,
                key: `user:${pp.profile.id}`,
                userId: pp.profile.id,
                username: pp.profile.username,
                displayName: pp.profile.displayName,
                avatarUrl: pp.profile.avatarUrl,
                lastPlayedAt: recent?.lastPlayedByPodPlayer[pp.id] ?? null,
              }
            : {
                kind: "guest" as const,
                key: `guest:${pp.displayName.trim().toLowerCase()}`,
                name: pp.displayName,
                commanderName: pp.defaultCommanderName,
                lastPlayedAt: recent?.lastPlayedByPodPlayer[pp.id] ?? null,
              },
        ),
    [podPlayers, recent, currentUserId],
  );

  const friendCandidates = React.useMemo<Candidate[]>(() => {
    const lastByUser = new Map(
      podPlayers.filter((pp) => pp.userId).map((pp) => [pp.userId!, recent?.lastPlayedByPodPlayer[pp.id] ?? null]),
    );
    return friends.map((f) => ({
      kind: "user" as const,
      key: `user:${f.id}`,
      userId: f.id,
      username: f.username,
      displayName: f.displayName,
      avatarUrl: f.avatarUrl,
      lastPlayedAt: lastByUser.get(f.id) ?? null,
    }));
  }, [friends, podPlayers, recent]);

  const selfCandidate: Candidate = {
    kind: "user",
    key: `user:${currentUserId}`,
    userId: currentUserId,
    username: currentUser?.username ?? "you",
    displayName: currentUser?.displayName ?? null,
    avatarUrl: currentUser?.avatarUrl ?? null,
  };

  const seatedKeys = new Set(participants.map(slotKey));
  const maxPlayers = selectedFormat?.maxPlayers ?? null;
  const seatsLeft = maxPlayers ? Math.max(0, maxPlayers - participants.length) : null;

  const handleAdd = async (added: AddedPlayer[]) => {
    setError(null);
    const slots: ParticipantSlot[] = [];
    for (const player of added) {
      if (player.kind === "user") {
        const decks = await fetchDecksForUser(player.userId);
        const lastDeck = recent?.lastDeckByUser[player.userId];
        slots.push({
          type: "registered",
          userId: player.userId,
          username: player.username,
          displayName: player.displayName ?? undefined,
          avatarUrl: player.avatarUrl ?? undefined,
          // Their deck from their last game in this pod, else unknown: owning
          // one deck doesn't mean they played it, and they pick it when they
          // confirm.
          deckId:
            lastDeck && decks.some((d) => d.id === lastDeck)
              ? lastDeck
              : undefined,
          deckFromLastGame: !!lastDeck && decks.some((d) => d.id === lastDeck),
          isWinner: false,
        });
      } else {
        slots.push({
          type: "placeholder",
          placeholderName: player.name,
          commanderName: player.kind === "guest" ? (player.commanderName ?? undefined) : undefined,
          isWinner: false,
        });
      }
    }
    setParticipants((prev) => settleWinners(selectedFormat, [...prev, ...slots]));
  };

  // ----------------------------------------
  // Row actions
  // ----------------------------------------

  // The bracket a seat without a deck is logged with: the one picked, else the
  // player's bracket from their last game in this pod, else 2. Locked once
  // logged, so filling in the deck later never moves ratings.
  const lastBracket = (slot: ParticipantSlot): Bracket | undefined =>
    slot.type === "registered" && slot.userId
      ? recent?.lastBracketByUser[slot.userId]
      : slot.placeholderName
        ? recent?.lastBracketByGuest[slot.placeholderName.trim().toLowerCase()]
        : undefined;
  const seatBracket = (slot: ParticipantSlot): Bracket => slot.bracket ?? lastBracket(slot) ?? DEFAULT_BRACKET;

  /** Where the bracket shown for a seat came from, so a guess never looks chosen */
  const bracketSource = (slot: ParticipantSlot): BracketSource =>
    slot.bracket ? "picked" : lastBracket(slot) ? "last-game" : "default";

  // Seats about to be logged at the default bracket because nobody set one
  const unsetBrackets = participants.filter(
    (p) =>
      !(p.type === "registered" && (p.deckId || p.userId === currentUserId)) && bracketSource(p) === "default",
  );

  const update = (index: number, patch: Partial<ParticipantSlot>) =>
    setParticipants((prev) => prev.map((p, i) => (i === index ? { ...p, ...patch } : p)));

  const toggleWinner = (index: number) => {
    // A team wins together, and only one team wins. In Pentagram two
    // neighbours can both win, but never two enemies. In FFA more than one
    // player can be marked.
    const team = teamFor(selectedFormat, index);
    const enemies: number[] = selectedFormat?.slug === "pentagram" ? getPentagramEnemies(index) : [];
    setParticipants((prev) => {
      const won = !prev[index].isWinner;
      return prev.map((p, i) => {
        if (i === index) return { ...p, isWinner: won };
        if (team) return { ...p, isWinner: won && teamFor(selectedFormat, i) === team };
        if (won && enemies.includes(i)) return { ...p, isWinner: false };
        return p;
      });
    });
  };

  const remove = (index: number) => 
    setParticipants((prev) => settleWinners(selectedFormat, prev.filter((_, i) => i !== index)));

  const move = (from: number, to: number) =>
    setParticipants((prev) => {
      const next = [...prev];
      const [slot] = next.splice(from, 1);
      next.splice(to, 0, slot);
      return settleWinners(selectedFormat, next);
    });

  // ----------------------------------------
  // Save
  // ----------------------------------------

  const buildMatchData = (): MatchData => {
    const slug = selectedFormat?.slug as FormatSlug;
    if (slug === "ffa" || slug === "1v1") return { format: slug };
    if (slug === "2v2" || slug === "3v3" || slug === "2hd") {
      const teamIds = new Set(participants.map((_, i) => getTeamId(slug, i) ?? ""));
      return {
        format: slug,
        teams: Object.fromEntries([...teamIds].map((id) => [id, { name: `Team ${id}` }])),
      };
    }
    if (slug === "pentagram") {
      const seatingOrder = participants.map((p) => p.userId || `placeholder-${p.placeholderName}`);
      return {
        format: "pentagram",
        seatingOrder: seatingOrder as [string, string, string, string, string],
      };
    }
    return { format: "ffa" };
  };

  const validate = (): string | null => {
    if (!selectedFormat) return "Pick a format";
    if (participants.length < selectedFormat.minPlayers) {
      return `${formatLabel(selectedFormat)} needs at least ${selectedFormat.minPlayers} players`;
    }
    if (selectedFormat.maxPlayers && participants.length > selectedFormat.maxPlayers) {
      return `${formatLabel(selectedFormat)} takes at most ${selectedFormat.maxPlayers} players`;
    }
    const resultError = getResultError(selectedFormat.slug, participants.length, winnerIndexes(participants));
    if (resultError) return resultError;
    if (!participants.some((p) => p.isWinner)) return "Tap Won on whoever won";
    const me = participants.find((p) => p.type === "registered" && p.userId === currentUserId);
    if (me && !me.deckId) {
      return currentUserDecks.length === 0
        ? "Make a deck first, so this game counts toward its stats"
        : "Pick your commander";
    }
    return null;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const validationError = validate();
    if (validationError) {
      setError(validationError);
      return;
    }

    setIsSubmitting(true);
    try {
      const participantInputs: ParticipantInput[] = participants.map((p, i) =>
        p.type === "registered"
          ? {
              type: "registered" as const,
              userId: p.userId!,
              deckId: p.deckId || null,
              team: teamFor(selectedFormat, i) ?? null,
              bracket: p.deckId ? null : seatBracket(p),
            }
          : {
              type: "placeholder" as const,
              placeholderName: p.placeholderName!,
              commanderName: p.commanderName || null,
              team: teamFor(selectedFormat, i) ?? null,
              bracket: seatBracket(p),
            },
      );
      const winnerIndices = winnerIndexes(participants);

      const result = await logMatch({
        formatId: selectedFormat!.id,
        playedAt: new Date(playedAt).toISOString(),
        notes: notes.trim() || null,
        matchData: buildMatchData(),
        participants: participantInputs,
        winnerIndices,
        podId: selectedPodId,
      });

      if (!result.success) throw new Error(result.error);
      router.push(`/match/${result.data.matchId}`);
    } catch (err) {
      console.error("Failed to log game:", err);
      setError(err instanceof Error ? err.message : "Couldn't log the game. Try again.");
      setIsSubmitting(false);
    }
  };

  const isPentagram = selectedFormat?.slug === "pentagram";
  const canAddMore = seatsLeft === null || seatsLeft > 0;
  const teamSize = (selectedFormat && getTeamSize(selectedFormat.slug)) ?? 1;
  const hasTeams = teamSize > 1;
  // Seats still to fill: up to the format's minimum, then up to a full team
  const seatsNeeded = Math.max(
    (selectedFormat?.minPlayers ?? 0) - participants.length,
    (teamSize - (participants.length % teamSize)) % teamSize,
  );

  const yourSeat = participants.findIndex((p) => p.type === "registered" && p.userId === currentUserId);

  /** Who a seat is with (teams) or against (Pentagram) */
  const seatNote = (index: number): string => {
    if (isPentagram) {
      const enemies = getPentagramEnemies(index).map((e) =>
        participants[e] ? slotName(participants[e]) : `seat ${e + 1}`,
      );
      return `Enemies: ${enemies.join(", ")}`;
    }
    const team = teamFor(selectedFormat, index);
    const partners = participants.filter((_, i) => i !== index && teamFor(selectedFormat, i) === team);
    return partners.length > 0 ? `With ${partners.map(slotName).join(", ")}` : "Needs a teammate";
  };

  return (
    <form onSubmit={handleSubmit} className={cn("space-y-4", className)}>
      {/* Pod, format and when, as one line of pills */}
      <div className="flex flex-wrap items-center gap-2">
        <Popover open={podMenuOpen} onOpenChange={setPodMenuOpen}>
          <PopoverTrigger asChild>
            <button
              type="button"
              aria-label={`Pod: ${selectedPod?.name ?? "none"}. Change pod`}
              className="inline-flex max-w-full items-center gap-1.5 rounded-full border border-card-border bg-card py-1.5 pl-3.5 pr-3 text-sm font-semibold text-text-1 transition-colors hover:border-card-border-hi"
            >
              <span className="truncate">{selectedPod?.name ?? "Pod"}</span>
              <ChevronDown className="h-3.5 w-3.5 shrink-0 text-text-2" />
            </button>
          </PopoverTrigger>
          <PopoverContent align="start" aria-label="Pod" className="max-h-80 w-64 overflow-y-auto px-3 py-1">
            <ul className="divide-y divide-card-border">
              {pods.map((pod) => {
                const active = pod.id === selectedPodId;
                return (
                  <li key={pod.id}>
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedPodId(pod.id);
                        formatTouched.current = false;
                        setPodMenuOpen(false);
                      }}
                      className="flex w-full items-center gap-3 py-3 text-left"
                    >
                      <span className="min-w-0 flex-1 truncate font-semibold text-text-1">{pod.name}</span>
                      {active && <Check className="h-4 w-4 text-accent" />}
                    </button>
                  </li>
                );
              })}
            </ul>
          </PopoverContent>
        </Popover>

        <Popover open={formatMenuOpen} onOpenChange={setFormatMenuOpen}>
          <PopoverTrigger asChild>
            <button
              type="button"
              aria-label={`Format: ${selectedFormat ? selectedFormat.name : "none"}. Change format`}
              className="inline-flex items-center gap-1.5 rounded-full border border-card-border bg-card py-1.5 pl-3.5 pr-3 text-sm font-semibold text-text-1 transition-colors hover:border-card-border-hi"
            >
              {selectedFormat ? formatLabel(selectedFormat) : "Format"}
              <ChevronDown className="h-3.5 w-3.5 text-text-2" />
            </button>
          </PopoverTrigger>
          <PopoverContent align="start" aria-label="Format" className="max-h-80 w-64 overflow-y-auto px-3 py-1">
            <ul className="divide-y divide-card-border">
              {formats.map((format) => {
                const active = format.id === selectedFormat?.id;
                return (
                  <li key={format.id}>
                    <button
                      type="button"
                      onClick={() => {
                        formatTouched.current = true;
                        setSelectedFormat(format);
                        setParticipants((prev) => prev.map((p) => ({ ...p, isWinner: false })));
                        setFormatMenuOpen(false);
                      }}
                      className="flex w-full items-center gap-3 py-3 text-left"
                    >
                      <span className="min-w-0 flex-1">
                        <span className="block font-semibold text-text-1">{format.name}</span>
                        <span className="block text-sm text-text-2">{formatPlayers(format)}</span>
                      </span>
                      {active && <Check className="h-4 w-4 text-accent" />}
                    </button>
                  </li>
                );
              })}
            </ul>
          </PopoverContent>
        </Popover>

        <span className="text-sm text-text-2">
          {whenLabel(playedAt)}{" "}
          <button
            type="button"
            onClick={() => setEditingDate((v) => !v)}
            className="text-accent hover:underline"
          >
            {editingDate ? "Done" : "Change"}
          </button>
        </span>
      </div>

      {editingDate && (
        <DateTimePicker
          value={playedAt}
          onChange={setPlayedAt}
          maxDate={new Date()}
          minDate={new Date(Date.now() - 30 * 24 * 60 * 60 * 1000)}
          className="max-w-xs"
        />
      )}

      {selectedPod?.needsApproval && (
        <p className="text-xs text-text-3">The pod owner approves games before they count here.</p>
      )}

      {/* Players */}
      <Card className="px-3 py-1 sm:px-4">
        <ul aria-label="Players" className="divide-y divide-card-border">
          {participants.map((slot, index) => (
            <React.Fragment key={slotKey(slot)}>
            {hasTeams && index % teamSize === 0 && (
              <li className="text-label pb-1 pt-3 text-text-2">Team {teamFor(selectedFormat, index)}</li>
            )}
            <LogPlayerRow
              slot={slot}
              isYou={slot.type === "registered" && slot.userId === currentUserId}
              decks={slot.type === "registered" && slot.userId ? (userDecks[slot.userId] ?? []) : []}
              onToggleWinner={() => toggleWinner(index)}
              onRemove={() => remove(index)}
              onSelectDeck={(deckId) => update(index, { deckId, deckFromLastGame: false })}
              onSelectGuestCommander={(name) => update(index, { commanderName: name })}
              bracket={seatBracket(slot)}
              bracketSource={bracketSource(slot)}
              onSelectBracket={(bracket) => update(index, { bracket })}
              onDeckCreated={
                slot.type === "registered" && slot.userId === currentUserId
                  ? (deck) =>
                      setUserDecks((prev) => ({
                        ...prev,
                        [currentUserId]: [...(prev[currentUserId] ?? []), deck],
                      }))
                  : undefined
              }
              seat={
                isPentagram || hasTeams
                  ? {
                      number: index + 1,
                      note: seatNote(index),
                      onUp: index > 0 ? () => move(index, index - 1) : undefined,
                      onDown: index < participants.length - 1 ? () => move(index, index + 1) : undefined,
                    }
                  : undefined
              }
            />
            </React.Fragment>
          ))}
          {canAddMore && (
            <li>
              <button
                type="button"
                onClick={() => setAddOpen(true)}
                className="flex w-full items-center gap-3 py-3 text-left text-text-2 transition-colors hover:text-text-1"
              >
                <span className="flex h-[70px] w-24 shrink-0 items-center justify-center rounded-md border border-dashed border-card-border-hi sm:h-[90px] sm:w-32">
                  <Plus className="h-5 w-5" />
                </span>
                <span className="text-sm font-semibold">
                  Add player
                  {selectedFormat && seatsNeeded > 0 && (
                    <span className="block text-xs font-normal text-text-3">
                      {seatsNeeded} more needed{" "}
                      {participants.length < selectedFormat.minPlayers
                        ? `for ${formatLabel(selectedFormat)}`
                        : "to fill the team"}
                    </span>
                  )}
                </span>
              </button>
            </li>
          )}
        </ul>
      </Card>

      {/* Pentagram: where everyone sits, updated as seats move */}
      {isPentagram && (
        <Card className="space-y-2 p-3 sm:p-4">
          <div className="flex items-baseline justify-between gap-3">
            <h2 className="text-label text-text-2">Seating order</h2>
            <span className="text-xs text-text-3">Lines join enemies</span>
          </div>
          <PentagramTable focusSeat={yourSeat === -1 ? null : yourSeat} className="max-w-sm">
            {[0, 1, 2, 3, 4].map((seat) => {
              const slot = participants[seat];
              if (!slot) {
                return (
                  <div
                    key={seat}
                    className="flex aspect-[5/6] items-center justify-center rounded-md border border-dashed border-card-border-hi bg-card text-xs text-text-3"
                  >
                    Seat {seat + 1}
                  </div>
                );
              }
              const isYou = seat === yourSeat;
              const decks = slot.userId ? (userDecks[slot.userId] ?? []) : [];
              return (
                <div
                  key={seat}
                  className={cn(
                    "rounded-md",
                    slot.isWinner ? "ring-2 ring-win" : isYou ? "ring-2 ring-accent-fill" : "ring-1 ring-card-border",
                  )}
                >
                  <CommanderArt
                    commanderName={slotCommander(slot, decks)?.commanderName ?? null}
                    fallbackName={slotName(slot)}
                    className="aspect-[5/6]"
                  >
                    <p className="truncate text-xs font-semibold text-white drop-shadow">
                      <span className="mr-1 text-white/60">{seat + 1}</span>
                      {isYou ? "You" : slotName(slot)}
                    </p>
                  </CommanderArt>
                </div>
              );
            })}
          </PentagramTable>
        </Card>
      )}

      {/* Notes, folded until wanted */}
      {showNotes ? (
        <textarea
          autoFocus
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          aria-label="Note"
          placeholder="Anything worth remembering? A big combo, a misplay."
          className="h-20 w-full resize-none rounded-lg border border-card-border bg-card px-3 py-2 text-sm text-text-1 placeholder:text-text-3 focus:border-accent-ring focus:outline-none"
        />
      ) : (
        <button type="button" onClick={() => setShowNotes(true)} className="text-sm text-text-2 hover:text-text-1">
          Add a note
        </button>
      )}

      {error && (
        <p role="alert" className="rounded-lg border border-loss/50 bg-loss/10 p-3 text-sm text-loss">
          {error}
        </p>
      )}

      {unsetBrackets.length > 0 && (
        <p className="text-sm text-text-2">
          <span className="font-semibold text-accent">Bracket not set</span> {unsetBrackets.map(slotName).join(", ")}
        </p>
      )}

      <div className="flex items-center gap-3">
        <Button type="submit" disabled={isSubmitting} className="flex-1 sm:flex-none sm:px-8">
          {isSubmitting ? "Logging…" : "Log game"}
        </Button>
        <Button type="button" variant="ghost" onClick={() => router.back()} disabled={isSubmitting}>
          Cancel
        </Button>
      </div>

      <AddPlayersSheet
        open={addOpen}
        onOpenChange={setAddOpen}
        podName={selectedPod?.name ?? null}
        podPlayers={podCandidates}
        friends={friendCandidates}
        seatedKeys={seatedKeys}
        self={selfCandidate}
        seatsLeft={seatsLeft}
        onAdd={handleAdd}
      />


    </form>
  );
}
