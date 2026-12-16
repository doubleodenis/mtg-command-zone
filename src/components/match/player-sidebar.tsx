"use client";

import * as React from "react";
import { useDraggable } from "@dnd-kit/core";
import { GripVertical } from "lucide-react";
import { cn } from "@/lib/utils";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import type { SearchResult } from "./match-form-types";

export type SidebarTab = "pod" | "friends";

/** A guest of the pod: a player without an account yet */
export type PodGuest = {
  /** pod_players id */
  id: string;
  name: string;
  /** The commander they last played, filled in when they're added */
  commanderName: string | null;
};

export type PlayerSidebarProps = {
  friends: SearchResult[];
  /** Registered players of the selected pod */
  podMembers: SearchResult[];
  /** Guests of the selected pod not yet seated */
  podGuests: PodGuest[];
  podName: string | null;
  excludeIds: string[];
  onClickAdd: (player: SearchResult) => void;
  onClickAddGuest: (guest: PodGuest) => void;
  className?: string;
};

function playerLabel(player: SearchResult) {
  return player.displayName || player.username;
}

export function PlayerSidebar({
  friends,
  podMembers,
  podGuests,
  podName,
  excludeIds,
  onClickAdd,
  onClickAddGuest,
  className,
}: PlayerSidebarProps) {
  const [activeTab, setActiveTab] = React.useState<SidebarTab>("pod");
  const [query, setQuery] = React.useState("");

  const activeList = activeTab === "friends" ? friends : podMembers;
  const needle = query.trim().toLowerCase();

  const visiblePlayers = activeList.filter((player) => {
    if (excludeIds.includes(player.id)) return false;
    if (!needle) return true;
    const haystack =
      `${player.displayName ?? ""} ${player.username}`.toLowerCase();
    return haystack.includes(needle);
  });

  const visibleGuests =
    activeTab === "pod"
      ? podGuests.filter((g) => !needle || g.name.toLowerCase().includes(needle))
      : [];

  return (
    <Card className={className} role="region" aria-label="Add players">
      <CardHeader>
        <CardTitle>Add Players</CardTitle>
      </CardHeader>
      <CardContent className="space-y-3">
        <div className="bg-card-raised border-card-border flex gap-1 rounded-lg border p-1">
          {(["pod", "friends"] as const).map((tab) => (
            <button
              key={tab}
              type="button"
              onClick={() => setActiveTab(tab)}
              aria-pressed={activeTab === tab}
              className={cn(
                "flex-1 rounded-md py-1.5 text-xs font-medium transition-colors",
                activeTab === tab
                  ? "bg-accent text-text-1"
                  : "text-text-2 hover:text-text-1",
              )}
            >
              {tab === "pod" ? "Pod" : "Friends"}
            </button>
          ))}
        </div>

        <input
          type="text"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Filter players..."
          className="bg-card border-card-border text-text-1 placeholder:text-text-2 focus:border-accent-ring focus:ring-accent-ring w-full rounded-md border px-3 py-1.5 text-sm focus:ring-1 focus:outline-none"
        />

        <div className="max-h-80 space-y-1 overflow-y-auto">
          {visiblePlayers.length === 0 && visibleGuests.length === 0 && (
            <p className="text-text-2 py-4 text-center text-xs">
              {activeTab === "pod"
                ? `No one else plays in ${podName ?? "this pod"} yet. Type a name in a seat to add a guest.`
                : "No players to show."}
            </p>
          )}
          {visiblePlayers.map((player) => (
            <DraggableSidebarRow key={player.id} player={player} onClickAdd={onClickAdd} />
          ))}
          {visibleGuests.length > 0 && (
            <p className="text-text-3 px-2 pt-2 text-[11px] font-medium uppercase tracking-wide">
              Guests
            </p>
          )}
          {visibleGuests.map((guest) => (
            <DraggableGuestRow key={guest.id} guest={guest} onClickAdd={onClickAddGuest} />
          ))}
        </div>
      </CardContent>
    </Card>
  );
}

function DraggableSidebarRow({
  player,
  onClickAdd,
}: {
  player: SearchResult;
  onClickAdd: (player: SearchResult) => void;
}) {
  const { attributes, listeners, setNodeRef, setActivatorNodeRef, isDragging } =
    useDraggable({ id: `sidebar:${player.id}` });

  return (
    <div
      ref={setNodeRef}
      className={cn(
        "hover:bg-card-raised flex w-full items-center gap-1 rounded-md transition-colors",
        isDragging && "opacity-50"
      )}
    >
      <button
        type="button"
        ref={setActivatorNodeRef}
        {...attributes}
        {...listeners}
        aria-label="Drag to add this player"
        className="text-text-2 hover:text-text-1 shrink-0 cursor-grab p-2 touch-none active:cursor-grabbing"
      >
        <GripVertical className="h-4 w-4" />
      </button>
      <button
        type="button"
        onClick={() => onClickAdd(player)}
        className="flex flex-1 items-center gap-2 p-2 text-left"
      >
        {player.avatarUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={player.avatarUrl}
            alt=""
            className="h-6 w-6 shrink-0 rounded-full"
          />
        ) : (
          <div className="bg-card-raised h-6 w-6 shrink-0 rounded-full" />
        )}
        <div className="min-w-0">
          <p className="text-text-1 truncate text-sm">
            {playerLabel(player)}
          </p>
          <p className="text-text-2 truncate text-xs">
            @{player.username}
          </p>
        </div>
      </button>
    </div>
  );
}

function DraggableGuestRow({
  guest,
  onClickAdd,
}: {
  guest: PodGuest;
  onClickAdd: (guest: PodGuest) => void;
}) {
  const { attributes, listeners, setNodeRef, setActivatorNodeRef, isDragging } =
    useDraggable({ id: `sidebar-guest:${guest.id}` });

  return (
    <div
      ref={setNodeRef}
      className={cn(
        "hover:bg-card-raised flex w-full items-center gap-1 rounded-md transition-colors",
        isDragging && "opacity-50"
      )}
    >
      <button
        type="button"
        ref={setActivatorNodeRef}
        {...attributes}
        {...listeners}
        aria-label="Drag to add this guest"
        className="text-text-2 hover:text-text-1 shrink-0 cursor-grab p-2 touch-none active:cursor-grabbing"
      >
        <GripVertical className="h-4 w-4" />
      </button>
      <button
        type="button"
        onClick={() => onClickAdd(guest)}
        className="flex flex-1 items-center gap-2 p-2 text-left"
      >
        <div className="bg-card-raised text-text-2 flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[10px]">
          {guest.name.slice(0, 2).toUpperCase()}
        </div>
        <div className="min-w-0">
          <p className="text-text-1 truncate text-sm">{guest.name}</p>
          <p className="text-text-2 truncate text-xs">
            {guest.commanderName ?? "Guest"}
          </p>
        </div>
      </button>
    </div>
  );
}
