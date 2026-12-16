"use client";

import * as React from "react";
import { createPortal } from "react-dom";
import { useRouter } from "next/navigation";
import {
  DndContext,
  DragOverlay,
  PointerSensor,
  KeyboardSensor,
  useSensor,
  useSensors,
  type DragEndEvent,
  type DragStartEvent,
} from "@dnd-kit/core";
import { Trophy } from "lucide-react";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { DateTimePicker } from "@/components/ui/date-time-picker";
import { createClient } from "@/lib/supabase/client";
import { getFriends } from "@/lib/supabase/profiles";
import { getPodPlayers } from "@/lib/supabase/pod-players";
import { logMatch } from "@/app/actions/match";
import type { FormatSummary, FormatSlug, MatchData } from "@/types/format";
import type { DeckSummary, ParticipantInput, ColorIdentity, PodPlayer } from "@/types";

import { FormatSelector } from "./format-selector";
import { PlayerSlot } from "./player-slot";
import { PentagramLayout } from "./pentagram-layout";
import { PlayerSidebar, type PodGuest } from "./player-sidebar";
import { DndSlot } from "./dnd-slot";
import type { ParticipantSlot, PodOption, SearchResult } from "./match-form-types";
import {
  findFirstEmptyIndex,
  replaceParticipant,
  shiftInsertParticipant,
  moveParticipant,
} from "@/lib/match-participants";
import Link from "next/link";

// ============================================
// Main Component
// ============================================

interface MatchFormProps {
  formats: FormatSummary[];
  currentUserId: string;
  currentUserDecks: DeckSummary[];
  currentUser?: SearchResult;
  /** Pods the user can log matches in */
  pods: PodOption[];
  /** The pod the form opens on: the last one used, or 'personal' */
  defaultPodId: string;
  className?: string;
}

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

  // Form state
  const [selectedFormat, setSelectedFormat] =
    React.useState<FormatSummary | null>(null);
  const [participants, setParticipants] = React.useState<ParticipantSlot[]>([]);
  const [playedAt, setPlayedAt] = React.useState(
    new Date().toISOString()
  );
  const [notes, setNotes] = React.useState("");
  const [selectedPodId, setSelectedPodId] = React.useState(defaultPodId);
  const selectedPod = pods.find((pod) => pod.id === selectedPodId) ?? null;

  // Deck cache for other users
  const [userDecks, setUserDecks] = React.useState<
    Record<string, DeckSummary[]>
  >({ [currentUserId]: currentUserDecks });

  // Friends list for the player sidebar (fetched once)
  const [friends, setFriends] = React.useState<SearchResult[]>([]);

  // Surfaces sidebar-related failures (fetch errors, full roster, etc.) to the user
  const [sidebarMessage, setSidebarMessage] = React.useState<string | null>(null);

  React.useEffect(() => {
    let cancelled = false;

    (async () => {
      const supabase = createClient();
      const result = await getFriends(supabase, currentUserId);
      if (cancelled) return;

      if (!result.success) {
        setSidebarMessage("Couldn't load friends list.");
        return;
      }

      setFriends(
        result.data.map((f) => ({
          id: f.id,
          username: f.username,
          displayName: f.displayName,
          avatarUrl: f.avatarUrl,
          isFriend: true,
          friendshipStatus: "accepted" as const,
        }))
      );
    })();

    return () => {
      cancelled = true;
    };
  }, [currentUserId]);

  // Pod players for the player sidebar, cached per pod id. The personal
  // option has no players yet until its pod exists.
  const [podPlayersCache, setPodPlayersCache] = React.useState<
    Record<string, PodPlayer[]>
  >({});

  React.useEffect(() => {
    if (selectedPodId === "personal" || selectedPodId in podPlayersCache) return;

    let cancelled = false;

    (async () => {
      const supabase = createClient();
      const result = await getPodPlayers(supabase, selectedPodId);
      if (cancelled) return;
      if (!result.success) {
        // Not cached, so picking the pod again retries the fetch.
        setSidebarMessage("Couldn't load this pod's players. Try again.");
        return;
      }
      setPodPlayersCache((prev) => ({ ...prev, [selectedPodId]: result.data }));
    })();

    return () => {
      cancelled = true;
    };
  }, [selectedPodId, podPlayersCache]);

  const podPlayers = React.useMemo(
    () => podPlayersCache[selectedPodId] ?? [],
    [podPlayersCache, selectedPodId]
  );

  // Registered pod players, shaped like friends for the sidebar
  const podMembers = React.useMemo<SearchResult[]>(
    () =>
      podPlayers
        .filter((pp) => pp.profile)
        .map((pp) => ({
          id: pp.profile!.id,
          username: pp.profile!.username,
          displayName: pp.profile!.displayName,
          avatarUrl: pp.profile!.avatarUrl,
        })),
    [podPlayers]
  );

  // Guests of the pod, with the commander they last played
  const podGuests = React.useMemo<PodGuest[]>(
    () =>
      podPlayers
        .filter((pp) => !pp.userId && !pp.claimedAt)
        .map((pp) => ({
          id: pp.id,
          name: pp.displayName,
          commanderName: pp.defaultCommanderName,
        })),
    [podPlayers]
  );

  // Initialize participants when format changes
  React.useEffect(() => {
    if (selectedFormat) {
      const minPlayers = selectedFormat.minPlayers;
      const slots: ParticipantSlot[] = Array(minPlayers).fill({
        type: "empty",
        isWinner: false,
      });
      setParticipants(slots);
    } else {
      setParticipants([]);
    }
  }, [selectedFormat]);

  // Fetch decks for a user
  const fetchDecksForUser = React.useCallback(async (userId: string) => {
    if (userDecks[userId]) return;

    const supabase = createClient();
    const { data } = await supabase
      .from("decks")
      .select("id, deck_name, commander_name, partner_name, color_identity, bracket, is_active")
      .eq("owner_id", userId)
      .eq("is_active", true);

    if (data) {
      setUserDecks((prev) => ({
        ...prev,
        [userId]: data.map((d) => ({
          id: d.id,
          deckName: d.deck_name,
          commanderName: d.commander_name,
          partnerName: d.partner_name,
          colorIdentity: d.color_identity as ColorIdentity,
          bracket: d.bracket as 1 | 2 | 3 | 4,
        })),
      }));
    }
  }, [userDecks]);

  // Add a registered player at a specific index
  const addRegisteredPlayerAt = React.useCallback(
    async (index: number, player: SearchResult) => {
      // Fetch decks for this user
      await fetchDecksForUser(player.id);

      const newParticipants = [...participants];
      newParticipants[index] = {
        type: "registered",
        userId: player.id,
        username: player.username,
        displayName: player.displayName || undefined,
        avatarUrl: player.avatarUrl || undefined,
        isWinner: false,
        team: getTeamForIndex(index),
      };
      setParticipants(newParticipants);
    },
    [participants, fetchDecksForUser]
  );

  // Add a sidebar player to the first empty slot; no-op if the roster is full
  const handleSidebarClickAdd = React.useCallback(
    (player: SearchResult) => {
      const emptyIndex = findFirstEmptyIndex(participants);
      if (emptyIndex === null) {
        setSidebarMessage("All player slots are full.");
        return;
      }
      setSidebarMessage(null);
      addRegisteredPlayerAt(emptyIndex, player);
    },
    [participants, addRegisteredPlayerAt]
  );

  // Build the slot for a pod guest, with their usual commander filled in
  const guestSlot = (guest: PodGuest, index: number): ParticipantSlot => ({
    type: "placeholder",
    placeholderName: guest.name,
    commanderName: guest.commanderName ?? undefined,
    isWinner: false,
    team: getTeamForIndex(index),
  });

  // Add a pod guest to the first empty slot; no-op if the roster is full
  const handleSidebarGuestAdd = (guest: PodGuest) => {
    const emptyIndex = findFirstEmptyIndex(participants);
    if (emptyIndex === null) {
      setSidebarMessage("All player slots are full.");
      return;
    }
    setSidebarMessage(null);
    setParticipants(replaceParticipant(participants, emptyIndex, guestSlot(guest, emptyIndex)));
  };

  // Set a slot as guest at a specific index
  const setAsGuestAt = React.useCallback(
    (index: number) => {
      const newParticipants = [...participants];
      newParticipants[index] = {
        type: "placeholder",
        placeholderName: "",
        isWinner: false,
        team: getTeamForIndex(index),
      };
      setParticipants(newParticipants);
    },
    [participants]
  );

  // Get team assignment based on index and format
  const getTeamForIndex = (index: number): string | undefined => {
    if (!selectedFormat?.hasTeams) return undefined;

    const slug = selectedFormat.slug as FormatSlug;
    if (slug === "1v1") {
      return index === 0 ? "A" : "B";
    }
    if (slug === "2v2") {
      return index < 2 ? "A" : "B";
    }
    if (slug === "3v3") {
      return index < 3 ? "A" : "B";
    }
    return undefined;
  };

  // Re-stamp every slot's team from its current index (used after drag moves)
  const restampTeams = (list: ParticipantSlot[]): ParticipantSlot[] =>
    list.map((p, i) => ({ ...p, team: getTeamForIndex(i) }));

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 4 } }),
    useSensor(KeyboardSensor)
  );

  // Preview shown in the DragOverlay while a drag is active
  type DragPreview = { label: string; avatarUrl?: string; isGuest?: boolean };
  const [dragPreview, setDragPreview] = React.useState<DragPreview | null>(null);
  // DragOverlay is portaled to document.body once mounted, so the drag
  // ghost renders above every ancestor's stacking context instead of
  // being clipped by a Card's rounded corners or a parent's overflow.
  const [isMounted, setIsMounted] = React.useState(false);
  React.useEffect(() => setIsMounted(true), []);

  const handleDragStart = React.useCallback(
    (event: DragStartEvent) => {
      const id = String(event.active.id);

      if (id.startsWith("sidebar:")) {
        const userId = id.slice("sidebar:".length);
        const player =
          friends.find((f) => f.id === userId) ||
          podMembers.find((m) => m.id === userId);
        if (player) {
          setDragPreview({
            label: player.displayName || player.username,
            avatarUrl: player.avatarUrl || undefined,
          });
        }
        return;
      }

      if (id.startsWith("sidebar-guest:")) {
        const guest = podGuests.find((g) => g.id === id.slice("sidebar-guest:".length));
        if (guest) setDragPreview({ label: guest.name, isGuest: true });
        return;
      }

      if (id.startsWith("seat:")) {
        const index = Number(id.slice("seat:".length));
        const slot = participants[index];
        if (!slot) return;
        if (slot.type === "registered") {
          setDragPreview({
            label: slot.displayName || slot.username || "Player",
            avatarUrl: slot.avatarUrl,
          });
        } else if (slot.type === "placeholder") {
          setDragPreview({
            label: slot.placeholderName || "Guest",
            isGuest: true,
          });
        }
      }
    },
    [friends, podMembers, podGuests, participants]
  );

  const handleDragCancel = React.useCallback(() => setDragPreview(null), []);

  const handleDropFromSidebar = React.useCallback(
    async (player: SearchResult | PodGuest, targetIndex: number) => {
      const targetSlot = participants[targetIndex];

      let newSlot: ParticipantSlot;
      if ("username" in player) {
        await fetchDecksForUser(player.id);
        newSlot = {
          type: "registered",
          userId: player.id,
          username: player.username,
          displayName: player.displayName || undefined,
          avatarUrl: player.avatarUrl || undefined,
          isWinner: false,
          team: getTeamForIndex(targetIndex),
        };
      } else {
        newSlot = guestSlot(player, targetIndex);
      }

      const isPentagram = selectedFormat?.slug === "pentagram";

      if (targetSlot.type === "empty" || isPentagram) {
        setParticipants(replaceParticipant(participants, targetIndex, newSlot));
        return;
      }

      const scopeIndices = selectedFormat?.hasTeams
        ? participants
            .map((_, i) => i)
            .filter((i) => getTeamForIndex(i) === getTeamForIndex(targetIndex))
        : participants.map((_, i) => i);

      const next = shiftInsertParticipant(participants, targetIndex, newSlot, scopeIndices);
      setParticipants(restampTeams(next));
    },
    [participants, fetchDecksForUser, selectedFormat]
  );

  const handleDragEnd = React.useCallback(
    (event: DragEndEvent) => {
      setDragPreview(null);

      const { active, over } = event;
      if (!over) return;

      const activeId = String(active.id);
      const overId = String(over.id);
      if (!overId.startsWith("slot:")) return;
      const targetIndex = Number(overId.slice("slot:".length));

      if (activeId.startsWith("sidebar:")) {
        const userId = activeId.slice("sidebar:".length);
        const player =
          friends.find((f) => f.id === userId) ||
          podMembers.find((m) => m.id === userId);
        if (!player) return;
        handleDropFromSidebar(player, targetIndex);
        return;
      }

      if (activeId.startsWith("sidebar-guest:")) {
        const guest = podGuests.find(
          (g) => g.id === activeId.slice("sidebar-guest:".length)
        );
        if (!guest) return;
        handleDropFromSidebar(guest, targetIndex);
        return;
      }

      if (activeId.startsWith("seat:")) {
        const fromIndex = Number(activeId.slice("seat:".length));
        if (fromIndex === targetIndex) return;
        const next = moveParticipant(participants, fromIndex, targetIndex);
        setParticipants(restampTeams(next));
      }
    },
    [friends, podMembers, podGuests, participants, handleDropFromSidebar]
  );

  // Remove a participant
  const removeParticipant = (index: number) => {
    const newParticipants = [...participants];
    newParticipants[index] = { type: "empty", isWinner: false };
    setParticipants(newParticipants);
  };

  // Toggle winner status (for team formats, toggle all team members at once)
  const toggleWinner = (index: number) => {
    const participant = participants[index];
    const team = participant.team || getTeamForIndex(index);
    
    // For team formats, toggle all members of the same team
    if (selectedFormat?.hasTeams && selectedFormat.slug !== 'pentagram' && team) {
      toggleTeamWinner(team);
    } else {
      // For non-team formats (FFA, pentagram), toggle individual
      const newParticipants = [...participants];
      newParticipants[index] = {
        ...newParticipants[index],
        isWinner: !newParticipants[index].isWinner,
      };
      setParticipants(newParticipants);
    }
  };

  // Toggle winner status for an entire team
  const toggleTeamWinner = (team: string) => {
    const newParticipants = [...participants];
    // Check if any team member is currently a winner
    const teamIsCurrentlyWinner = newParticipants.some(
      (p, i) => getTeamForIndex(i) === team && p.isWinner
    );
    // Toggle all team members to the opposite state
    newParticipants.forEach((p, i) => {
      if (getTeamForIndex(i) === team) {
        newParticipants[i] = { ...p, isWinner: !teamIsCurrentlyWinner };
      }
    });
    setParticipants(newParticipants);
  };

  // Check if a team has any winner
  const isTeamWinner = (team: string): boolean => {
    return participants.some((p, i) => getTeamForIndex(i) === team && p.isWinner);
  };

  // Select deck for participant
  const selectDeck = (index: number, deckId: string) => {
    const newParticipants = [...participants];
    const deck = Object.values(userDecks)
      .flat()
      .find((d) => d.id === deckId);
    newParticipants[index] = {
      ...newParticipants[index],
      deckId: deckId || undefined,
      deckName: deck?.deckName ?? undefined,
    };
    setParticipants(newParticipants);
  };

  // Update placeholder name
  const updatePlaceholderName = (index: number, name: string) => {
    const newParticipants = [...participants];
    newParticipants[index] = {
      ...newParticipants[index],
      placeholderName: name,
    };
    setParticipants(newParticipants);
  };

  // Update commander name for placeholder players
  const updateCommanderName = (index: number, name: string) => {
    const newParticipants = [...participants];
    newParticipants[index] = {
      ...newParticipants[index],
      commanderName: name || undefined,
    };
    setParticipants(newParticipants);
  };

  // Add empty slot (for FFA with more players)
  const addSlot = () => {
    if (!selectedFormat) return;
    if (selectedFormat.maxPlayers && participants.length >= selectedFormat.maxPlayers) {
      return;
    }
    setParticipants([...participants, { type: "empty", isWinner: false }]);
  };

  // Remove empty slot (for FFA)
  const removeEmptySlot = () => {
    if (!selectedFormat) return;
    if (participants.length <= selectedFormat.minPlayers) return;

    // Remove last empty slot
    const lastEmptyIndex = participants.map((p) => p.type).lastIndexOf("empty");
    if (lastEmptyIndex !== -1) {
      const newParticipants = [...participants];
      newParticipants.splice(lastEmptyIndex, 1);
      setParticipants(newParticipants);
    }
  };

  // Build match data based on format
  const buildMatchData = (): MatchData => {
    const slug = selectedFormat?.slug as FormatSlug;

    if (slug === "ffa" || slug === "1v1") {
      return { format: slug };
    }

    if (slug === "2v2" || slug === "3v3") {
      return {
        format: slug,
        teams: {
          A: { name: "Team A" },
          B: { name: "Team B" },
        },
      };
    }

    if (slug === "pentagram") {
      // For pentagram, seating order is the order of participants
      const seatingOrder = participants
        .filter((p) => p.type !== "empty")
        .map((p) => p.userId || `placeholder-${p.placeholderName}`);

      return {
        format: "pentagram",
        seatingOrder: seatingOrder as [string, string, string, string, string],
      };
    }

    return { format: "ffa" };
  };

  // Validate form
  const validateForm = (): string | null => {
    if (!selectedFormat) {
      return "Please select a format";
    }

    const filledParticipants = participants.filter((p) => p.type !== "empty");

    if (filledParticipants.length < selectedFormat.minPlayers) {
      return `${selectedFormat.name} requires at least ${selectedFormat.minPlayers} players`;
    }

    // Check for placeholders without names
    const emptyPlaceholders = participants.filter(
      (p) => p.type === "placeholder" && !p.placeholderName?.trim()
    );
    if (emptyPlaceholders.length > 0) {
      return "Please enter names for all guest players";
    }

    // Check for at least one winner
    const winners = participants.filter((p) => p.isWinner);
    if (winners.length === 0) {
      return "Please select at least one winner";
    }

    // Check that current user (if participating) has selected a deck
    const currentUserParticipant = participants.find(
      (p) => p.type === "registered" && p.userId === currentUserId
    );
    if (currentUserParticipant && !currentUserParticipant.deckId) {
      return "Please select a deck for yourself";
    }

    // For team formats, validate winner consistency
    if (selectedFormat.hasTeams && selectedFormat.slug !== "pentagram") {
      const winnerTeams = new Set(winners.map((p) => p.team));
      if (winnerTeams.size > 1) {
        return "All winners must be on the same team";
      }
    }

    return null;
  };

  // Submit form
  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    const validationError = validateForm();
    if (validationError) {
      setError(validationError);
      return;
    }

    setIsSubmitting(true);

    try {
      // Build participant inputs
      const participantInputs: ParticipantInput[] = participants
        .filter((p) => p.type !== "empty")
        .map((p) => {
          if (p.type === "registered") {
            return {
              type: "registered" as const,
              userId: p.userId!,
              deckId: p.deckId || null,
              team: p.team || null,
            };
          } else {
            return {
              type: "placeholder" as const,
              placeholderName: p.placeholderName!,
              commanderName: p.commanderName || null,
              team: p.team || null,
            };
          }
        });

      // Find winner indices
      const winnerIndices = participants
        .map((p, i) => (p.isWinner && p.type !== "empty" ? i : -1))
        .filter((i) => i !== -1);

      // Adjust winner indices for filtered participants
      const filledIndices = participants
        .map((p, i) => (p.type !== "empty" ? i : -1))
        .filter((i) => i !== -1);
      const adjustedWinnerIndices = winnerIndices.map((wi) =>
        filledIndices.indexOf(wi)
      );

      // Create match via server action (handles rating calculation for creator)
      const result = await logMatch({
        formatId: selectedFormat!.id,
        playedAt: new Date(playedAt).toISOString(),
        notes: notes || null,
        matchData: buildMatchData(),
        participants: participantInputs,
        winnerIndices: adjustedWinnerIndices,
        podId: selectedPodId,
      });

      if (!result.success) {
        throw new Error(result.error);
      }

      // Navigate to the new match
      router.push(`/match/${result.data.matchId}`);
    } catch (err) {
      console.error("Failed to create match:", err);
      setError(err instanceof Error ? err.message : "Failed to create match");
    } finally {
      setIsSubmitting(false);
    }
  };

  // Get IDs to exclude from search
  const excludeIds = participants
    .filter((p) => p.type === "registered" && p.userId)
    .map((p) => p.userId!);

  // Guest names already seated, so the sidebar hides those guests
  const seatedGuestNames = participants
    .filter((p) => p.type === "placeholder" && p.placeholderName?.trim())
    .map((p) => p.placeholderName!.trim().toLowerCase());

  // Is FFA format with flexible player count?
  const isFlexibleFormat =
    selectedFormat?.slug === "ffa" && !selectedFormat.maxPlayers;

  return (
    <form onSubmit={handleSubmit} className={cn("space-y-6", className)}>
      {/* Warning if current user has no decks */}
      {currentUserDecks.length === 0 && (
        <div className="p-4 rounded-lg bg-gold/10 border border-gold/50">
          <p className="text-sm text-gold font-medium mb-1">
            You don't have any decks yet
          </p>
          <p className="text-xs text-text-2 mb-2">
            Create a deck before logging a match so you can track your commander stats.
          </p>
          <Link
            href="/decks/new"
            className="text-xs text-accent hover:underline"
          >
            Create your first deck →
          </Link>
        </div>
      )}

      {/* Pod Selection */}
      <Card>
        <CardHeader>
          <CardTitle>Pod</CardTitle>
        </CardHeader>
        <CardContent className="space-y-2">
          <label htmlFor="match-pod" className="sr-only">
            Pod
          </label>
          <select
            id="match-pod"
            value={selectedPodId}
            onChange={(e) => {
              setSelectedPodId(e.target.value);
              setSidebarMessage(null);
            }}
            className="w-full rounded-md px-3 py-2 bg-card border border-card-border text-text-1 text-sm focus:outline-none focus:border-accent-ring focus:ring-1 focus:ring-accent-ring"
          >
            {pods.map((pod) => (
              <option key={pod.id} value={pod.id}>
                {pod.name}
              </option>
            ))}
          </select>
          <p className="text-xs text-text-2">
            {selectedPod?.needsApproval
              ? "The pod owner approves matches before they count here."
              : selectedPod?.isPersonal
                ? "Games that don't belong to a shared pod."
                : "The match and its ratings belong to this pod."}
          </p>
        </CardContent>
      </Card>

      {/* Format Selection */}
      <Card>
        <CardHeader>
          <CardTitle>Game Format</CardTitle>
        </CardHeader>
        <CardContent>
          <FormatSelector
            formats={formats}
            selectedFormat={selectedFormat}
            onSelect={setSelectedFormat}
          />
        </CardContent>
      </Card>

      {/* Participants */}
      {selectedFormat && (
        <DndContext
          sensors={sensors}
          onDragStart={handleDragStart}
          onDragEnd={handleDragEnd}
          onDragCancel={handleDragCancel}
        >
        <div className="md:grid md:grid-cols-[1fr_280px] gap-4">
          <div className="mb-4 md:mb-0 md:order-2">
            <PlayerSidebar
              friends={friends}
              podMembers={podMembers}
              podGuests={podGuests.filter(
                (g) => !seatedGuestNames.includes(g.name.trim().toLowerCase())
              )}
              podName={selectedPod?.name ?? null}
              excludeIds={excludeIds}
              onClickAdd={handleSidebarClickAdd}
              onClickAddGuest={handleSidebarGuestAdd}
            />
            {sidebarMessage && (
              <p className="text-xs text-loss mt-2">{sidebarMessage}</p>
            )}
          </div>
          <Card className="md:order-1">
            <CardHeader>
              <div className="flex items-center justify-between">
                <CardTitle>Players</CardTitle>
                <div className="flex items-center gap-2">
                  {selectedFormat && (
                    <Badge variant="outline">
                      {participants.filter((p) => p.type !== "empty").length} /{" "}
                      {selectedFormat.maxPlayers || `${selectedFormat.minPlayers}+`}
                    </Badge>
                  )}
                  {isFlexibleFormat && (
                    <div className="flex gap-1">
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        onClick={removeEmptySlot}
                        disabled={participants.length <= selectedFormat.minPlayers}
                      >
                        −
                      </Button>
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        onClick={addSlot}
                      >
                        +
                      </Button>
                    </div>
                  )}
                </div>
              </div>
            </CardHeader>
            <CardContent>
              {/* Team-based layout for team formats */}
              {selectedFormat.hasTeams ? (
                <div className="flex flex-col md:grid md:grid-cols-[minmax(300px,1fr)_auto_minmax(300px,1fr)] gap-4">
                  {/* Team A */}
                  <div className="space-y-3">
                    <div className={cn(
                      "flex items-center gap-2 pb-2 border-b transition-colors",
                      isTeamWinner('A') ? "border-win/50" : "border-card-border"
                    )}>
                      <div className={cn(
                        "w-3 h-3 rounded-full transition-colors",
                        isTeamWinner('A') ? "bg-win" : "bg-accent"
                      )} />
                      <span className="text-sm font-semibold text-text-1">Team A</span>
                      <button
                        type="button"
                        onClick={() => toggleTeamWinner('A')}
                        className={cn(
                          "ml-auto p-1.5 rounded transition-colors text-xs flex items-center gap-1",
                          isTeamWinner('A')
                            ? "bg-win text-text-1"
                            : "bg-card-raised text-text-2 hover:text-text-1 hover:bg-accent/10"
                        )}
                        title={isTeamWinner('A') ? "Remove team win" : "Mark team as winner"}
                      >
                        <Trophy className="w-4 h-4" />
                        <span className="text-xs font-medium">{isTeamWinner('A') ? "Winner" : "Won"}</span>
                      </button>
                    </div>
                    {participants
                      .map((slot, index) => ({ slot, index }))
                      .filter(({ index }) => getTeamForIndex(index) === "A")
                      .map(({ slot, index }) => (
                        <DndSlot key={index} index={index} draggable={slot.type !== "empty"}>
                          <PlayerSlot
                            slot={slot}
                            index={index}
                            currentUserId={currentUserId}
                            onSelectPlayer={(player) => addRegisteredPlayerAt(index, player)}
                            onSetAsGuest={() => setAsGuestAt(index)}
                            onRemove={() => removeParticipant(index)}
                            onToggleWinner={() => toggleWinner(index)}
                            onSelectDeck={(deckId) => selectDeck(index, deckId)}
                            onChangePlaceholderName={(name) =>
                              updatePlaceholderName(index, name)
                            }
                            onChangeCommanderName={(name) =>
                              updateCommanderName(index, name)
                            }
                            availableDecks={
                              slot.type === "registered" && slot.userId
                                ? userDecks[slot.userId] || []
                                : []
                            }
                            isTeamFormat={true}
                            team="A"
                            excludeIds={excludeIds}
                            currentUser={currentUser}
                            hideWinnerButton={true}
                          />
                        </DndSlot>
                      ))}
                  </div>

                  {/* VS Divider - horizontal on mobile, vertical on desktop */}
                  <div className="flex md:flex-col items-center justify-center py-2 md:py-0 md:px-2">
                    <div className="flex-1 h-px md:h-auto md:w-px bg-card-border" />
                    <div className="mx-3 md:mx-0 md:my-3 px-3 py-1.5 rounded-full bg-card-raised border border-card-border">
                      <span className="text-xs font-bold text-text-2">VS</span>
                    </div>
                    <div className="flex-1 h-px md:h-auto md:w-px bg-card-border" />
                  </div>

                  {/* Team B */}
                  <div className="space-y-3">
                    <div className={cn(
                      "flex items-center gap-2 pb-2 border-b transition-colors",
                      isTeamWinner('B') ? "border-win/50" : "border-card-border"
                    )}>
                      <div className={cn(
                        "w-3 h-3 rounded-full transition-colors",
                        isTeamWinner('B') ? "bg-win" : "bg-loss"
                      )} />
                      <span className="text-sm font-semibold text-text-1">Team B</span>
                      <button
                        type="button"
                        onClick={() => toggleTeamWinner('B')}
                        className={cn(
                          "ml-auto p-1.5 rounded transition-colors text-xs flex items-center gap-1",
                          isTeamWinner('B')
                            ? "bg-win text-text-1"
                            : "bg-card-raised text-text-2 hover:text-text-1 hover:bg-accent/10"
                        )}
                        title={isTeamWinner('B') ? "Remove team win" : "Mark team as winner"}
                      >
                        <Trophy className="w-4 h-4" />
                        <span className="text-xs font-medium">{isTeamWinner('B') ? "Winner" : "Won"}</span>
                      </button>
                    </div>
                    {participants
                      .map((slot, index) => ({ slot, index }))
                      .filter(({ index }) => getTeamForIndex(index) === "B")
                      .map(({ slot, index }) => (
                        <DndSlot key={index} index={index} draggable={slot.type !== "empty"}>
                          <PlayerSlot
                            slot={slot}
                            index={index}
                            currentUserId={currentUserId}
                            onSelectPlayer={(player) => addRegisteredPlayerAt(index, player)}
                            onSetAsGuest={() => setAsGuestAt(index)}
                            onRemove={() => removeParticipant(index)}
                            onToggleWinner={() => toggleWinner(index)}
                            onSelectDeck={(deckId) => selectDeck(index, deckId)}
                            onChangePlaceholderName={(name) =>
                              updatePlaceholderName(index, name)
                            }
                            onChangeCommanderName={(name) =>
                              updateCommanderName(index, name)
                            }
                            availableDecks={
                              slot.type === "registered" && slot.userId
                                ? userDecks[slot.userId] || []
                                : []
                            }
                            isTeamFormat={true}
                            team="B"
                            excludeIds={excludeIds}
                            currentUser={currentUser}
                            hideWinnerButton={true}
                          />
                        </DndSlot>
                      ))}
                  </div>
                </div>
              ) : selectedFormat.slug === "pentagram" ? (
                /* Pentagram layout - pentagon with enemies shown */
                <PentagramLayout
                  participants={participants}
                  currentUserId={currentUserId}
                  onSelectPlayer={(index, player) => addRegisteredPlayerAt(index, player)}
                  onSetAsGuest={(index) => setAsGuestAt(index)}
                  onRemove={(index) => removeParticipant(index)}
                  onToggleWinner={(index) => toggleWinner(index)}
                  onSelectDeck={(index, deckId) => selectDeck(index, deckId)}
                  onChangePlaceholderName={(index, name) => updatePlaceholderName(index, name)}
                  onChangeCommanderName={(index, name) => updateCommanderName(index, name)}
                  userDecks={userDecks}
                  excludeIds={excludeIds}
                  currentUser={currentUser}
                />
              ) : (
                /* Non-team layout (FFA) */
                <div className="space-y-3">
                  {participants.map((slot, index) => (
                    <DndSlot key={index} index={index} draggable={slot.type !== "empty"}>
                      <PlayerSlot
                        slot={slot}
                        index={index}
                        currentUserId={currentUserId}
                        onSelectPlayer={(player) => addRegisteredPlayerAt(index, player)}
                        onSetAsGuest={() => setAsGuestAt(index)}
                        onRemove={() => removeParticipant(index)}
                        onToggleWinner={() => toggleWinner(index)}
                        onSelectDeck={(deckId) => selectDeck(index, deckId)}
                        onChangePlaceholderName={(name) =>
                          updatePlaceholderName(index, name)
                        }
                        onChangeCommanderName={(name) =>
                          updateCommanderName(index, name)
                        }
                        availableDecks={
                          slot.type === "registered" && slot.userId
                            ? userDecks[slot.userId] || []
                            : []
                        }
                        isTeamFormat={false}
                        team={undefined}
                        excludeIds={excludeIds}
                        currentUser={currentUser}
                      />
                    </DndSlot>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        </div>
        {isMounted &&
          createPortal(
            <DragOverlay>
              {dragPreview && (
                <div className="flex items-center gap-2 rounded-lg border border-accent bg-card px-3 py-2 shadow-xl">
                  {dragPreview.avatarUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={dragPreview.avatarUrl}
                      alt=""
                      className="h-8 w-8 rounded-full"
                    />
                  ) : (
                    <div className="flex h-8 w-8 items-center justify-center rounded-full bg-card-raised text-sm text-text-2">
                      {dragPreview.isGuest
                        ? "👤"
                        : dragPreview.label.charAt(0).toUpperCase()}
                    </div>
                  )}
                  <span className="text-sm font-medium text-text-1">
                    {dragPreview.label}
                  </span>
                </div>
              )}
            </DragOverlay>,
            document.body
          )}
        </DndContext>
      )}

      {/* Match Details */}
      {selectedFormat && (
        <Card>
          <CardHeader>
            <CardTitle>Match Details</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div>
              <label className="text-sm font-medium text-text-1 block mb-2">
                Date & Time
              </label>
              <DateTimePicker
                value={playedAt}
                onChange={(value) => setPlayedAt(value)}
                maxDate={new Date()}
                minDate={new Date(Date.now() - 30 * 24 * 60 * 60 * 1000)} // 30 days ago
                className="max-w-xs"
              />
            </div>
            <div>
              <label className="text-sm font-medium text-text-1 block mb-2">
                Notes (optional)
              </label>
              <textarea
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Add any notes about this match..."
                className="w-full h-24 rounded-md px-4 py-2 bg-card border border-card-border text-text-1 placeholder:text-text-2 resize-none focus:outline-none focus:border-accent-ring focus:ring-1 focus:ring-accent-ring"
              />
            </div>
          </CardContent>
        </Card>
      )}

      {/* Error display */}
      {error && (
        <div className="p-3 rounded-lg bg-loss/10 border border-loss/50 text-loss text-sm">
          {error}
        </div>
      )}

      {/* Submit */}
      {selectedFormat && (
        <div className="flex gap-3 justify-end">
          <Button
            type="button"
            variant="secondary"
            onClick={() => router.back()}
            disabled={isSubmitting}
          >
            Cancel
          </Button>
          <Button type="submit" disabled={isSubmitting}>
            {isSubmitting ? "Creating..." : "Create Match"}
          </Button>
        </div>
      )}
    </form>
  );
}
