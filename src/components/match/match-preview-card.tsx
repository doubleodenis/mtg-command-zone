import { Fragment } from "react";
import Link from "next/link";
import { Card } from "@/components/ui/card";
import { ColorIdentity, RatingDelta } from "@/components/ui";
import { CommanderArt } from "@/components/ui/commander-art";
import { cn } from "@/lib/utils";
import { getSeatRelationship, getTeamSize } from "@/types/format";
import type {
  FormatSlug,
  MatchCardData,
  ParticipantDataPentagram,
  ParticipantDisplayInfo,
} from "@/types";

export const FORMAT_SHORT: Record<FormatSlug, string> = {
  "1v1": "1v1",
  "2v2": "2v2",
  "3v3": "3v3",
  "2hd": "2HD",
  ffa: "FFA",
  pentagram: "Pentagram",
};

function isTeamFormat(formatSlug: FormatSlug): boolean {
  return getTeamSize(formatSlug) !== null;
}

/** Seat order for Pentagram, team order for team formats, logged order otherwise */
export function orderParticipants(match: MatchCardData): ParticipantDisplayInfo[] {
  if (match.formatSlug === "pentagram") {
    return [...match.participants].sort((a, b) => {
      const seatA = (a.participantData as ParticipantDataPentagram | null)?.seatPosition ?? 0;
      const seatB = (b.participantData as ParticipantDataPentagram | null)?.seatPosition ?? 0;
      return seatA - seatB;
    });
  }
  if (isTeamFormat(match.formatSlug)) {
    return [...match.participants].sort((a, b) => (a.team ?? "").localeCompare(b.team ?? ""));
  }
  return match.participants;
}

/**
 * Team games split into their teams, the viewer's team first. Null when the
 * seats have no teams recorded, so the card falls back to one row.
 */
export function groupTeams(
  participants: ParticipantDisplayInfo[],
  user: ParticipantDisplayInfo | null,
): { key: string; players: ParticipantDisplayInfo[] }[] | null {
  const byTeam = new Map<string, ParticipantDisplayInfo[]>();
  for (const p of participants) {
    if (!p.team) return null;
    byTeam.set(p.team, [...(byTeam.get(p.team) ?? []), p]);
  }
  if (byTeam.size < 2) return null;
  const teams = [...byTeam.entries()].map(([key, players]) => ({ key, players }));
  if (user?.team) teams.sort((a, b) => Number(b.key === user.team) - Number(a.key === user.team));
  return teams;
}

function isEnemyOf(
  participant: ParticipantDisplayInfo,
  user: ParticipantDisplayInfo | null,
): boolean {
  const mine = user?.participantData;
  const theirs = participant.participantData;
  if (!user || participant.id === user.id) return false;
  if (mine?.format !== "pentagram" || theirs?.format !== "pentagram") return false;
  return (
    getSeatRelationship(
      "pentagram",
      { team: null, seatPosition: mine.seatPosition },
      { team: null, seatPosition: theirs.seatPosition },
    ) === "enemy"
  );
}

export function formatShortDate(iso: string): string {
  return new Date(iso).toLocaleDateString("en-US", { month: "short", day: "numeric" });
}

export function MetaBadge({ children, className }: { children: React.ReactNode; className?: string }) {
  return (
    <span
      className={cn(
        "inline-flex items-center whitespace-nowrap rounded-[5px] border border-card-border bg-card-raised px-1.5 py-0.5 text-xs font-medium text-text-2",
        className,
      )}
    >
      {children}
    </span>
  );
}

interface ArtTileProps {
  participant: ParticipantDisplayInfo;
  isYou: boolean;
  isEnemy: boolean;
  /** Show this seat's rating change under the tile */
  showDelta?: boolean;
}

function ArtTile({ participant, isYou, isEnemy, showDelta = false }: ArtTileProps) {
  const tile = <ArtTileFace participant={participant} isYou={isYou} isEnemy={isEnemy} />;
  if (!showDelta) return tile;
  return (
    <div className="min-w-0 space-y-1">
      {tile}
      <div className="flex h-5 items-baseline gap-1.5 px-0.5">
        {participant.ratingDelta && (
          <>
            <span className="font-display text-sm font-semibold tabular-nums text-text-1">
              {participant.ratingDelta.after.toLocaleString()}
            </span>
            <RatingDelta delta={participant.ratingDelta.delta} size="sm" className="font-semibold" />
          </>
        )}
      </div>
    </div>
  );
}

function ArtTileFace({ participant, isYou, isEnemy }: Omit<ArtTileProps, "showDelta">) {
  const commanderName =
    participant.deck?.commanderName ?? participant.guestCommanderName ?? null;
  const colors = participant.deck?.colorIdentity ?? [];

  return (
    <div
      className={cn(
        "relative min-w-0 rounded-md",
        participant.isWinner
          ? "ring-2 ring-win"
          : isYou
            ? "ring-2 ring-accent-fill"
            : isEnemy
              ? "ring-1 ring-loss/70"
              : "ring-1 ring-card-border",
      )}
    >
      <CommanderArt
        commanderName={commanderName}
        fallbackName={participant.name}
        className="h-36 w-full @lg:h-52"
      >
        {colors.length > 0 && <ColorIdentity colors={colors} size="sm" className="mb-0.5" />}
        <p className="truncate text-xs font-semibold text-white drop-shadow">
          {participant.name}
        </p>
        {commanderName && (
          <p className="truncate text-[11px] text-white/75">{commanderName}</p>
        )}
      </CommanderArt>
      {(participant.isWinner || isYou) && (
        <div className="absolute left-1 top-1 flex gap-1">
          {participant.isWinner && (
            <span className="rounded bg-win px-1 text-[10px] font-bold leading-4 text-black">
              Won
            </span>
          )}
          {isYou && (
            <span className="rounded bg-accent-fill px-1 text-[10px] font-bold leading-4 text-white">
              You
            </span>
          )}
        </div>
      )}
    </div>
  );
}

/** A team's tiles in one box, green when they won */
export function TeamBox({
  isWinner,
  size,
  children,
}: {
  isWinner: boolean;
  /** Players on the team */
  size: number;
  children: React.ReactNode;
}) {
  return (
    <div
      className={cn(
        "grid gap-1.5 rounded-lg border p-1.5 [grid-template-columns:repeat(var(--size),minmax(0,1fr))]",
        isWinner ? "border-win-ring bg-win-subtle" : "border-card-border bg-card-raised",
      )}
      style={{ "--size": size } as React.CSSProperties}
    >
      {children}
    </div>
  );
}

interface MatchPreviewCardProps {
  match: MatchCardData;
  /** Show the viewer's rating change for this game */
  showElo?: boolean;
  /** Show the pod's name as a badge (dashboard, where games come from many pods) */
  showPod?: boolean;
  className?: string;
}

/**
 * A game as a row of commander art under a scoreboard line: your rating
 * change, format, player count and pod, and the date. Winner outlined in
 * green, your seat in purple. Sizes itself to its own width, so it works in
 * a wide column, a sidebar or on a phone.
 */
export function MatchPreviewCard({
  match,
  showElo = false,
  showPod = false,
  className,
}: MatchPreviewCardProps) {
  const user = match.userParticipant;
  const participants = orderParticipants(match);
  const delta = showElo ? (user?.ratingDelta?.delta ?? null) : null;
  // Without the viewer's own change (signed out, or a game they didn't
  // play), each seat shows its rating and change under its tile instead.
  const seatDeltas = delta === null && match.participants.some((p) => p.ratingDelta !== null);
  const format = FORMAT_SHORT[match.formatSlug] ?? match.formatName;
  const narrowCols = participants.length <= 4 ? participants.length : 3;
  const teams = isTeamFormat(match.formatSlug) ? groupTeams(participants, user) : null;
  const stackTeams = participants.length > 4;

  return (
    <Link href={`/match/${match.id}`} className={cn("block @container", className)}>
      <Card className="p-3 transition-colors hover:border-card-border-hi">
        <div className="mb-3 flex items-center gap-3">
          {delta !== null && (
            <RatingDelta delta={delta} size="lg" className="font-display text-2xl font-bold @lg:text-3xl" />
          )}
          <div className="flex min-w-0 flex-1 flex-wrap items-center gap-1.5">
            <MetaBadge>{format}</MetaBadge>
            <MetaBadge>{match.participantCount}P</MetaBadge>
            {showPod && match.podName && (
              <MetaBadge className="hidden @md:inline-flex">{match.podName}</MetaBadge>
            )}
          </div>
          <span className="shrink-0 text-xs text-text-3">{formatShortDate(match.playedAt)}</span>
        </div>
        {teams && teams.length > 2 ? (
          // Three or four teams: each team as its own box, two boxes a row
          <div
            className={cn(
              "grid grid-cols-2 gap-2",
              teams.length === 3 && "@lg:grid-cols-3",
            )}
          >
            {teams.map((team) => (
              <TeamBox key={team.key} size={team.players.length} isWinner={team.players.some((p) => p.isWinner)}>
                {team.players.map((p) => (
                  <ArtTile
                    key={p.id}
                    participant={p}
                    isYou={user?.id === p.id}
                    isEnemy={false}
                    showDelta={seatDeltas}
                  />
                ))}
              </TeamBox>
            ))}
          </div>
        ) : teams ? (
          // Team games: each team as its own group, split by "vs". Side by
          // side, except 3v3 on a narrow card, where the teams stack.
          <div className={cn("flex gap-2", stackTeams ? "flex-col @lg:flex-row" : "flex-row")}>
            {teams.map((team, i) => (
              <Fragment key={team.key}>
                {i > 0 && (
                  <div
                    className={cn(
                      "flex items-center gap-2",
                      stackTeams ? "@lg:flex-col @lg:justify-center" : "flex-col justify-center",
                    )}
                    aria-hidden
                  >
                    <span className={cn("flex-1 bg-card-border", stackTeams ? "h-px @lg:h-auto @lg:w-px" : "w-px")} />
                    <span className="font-display text-xs font-bold uppercase text-text-3">vs</span>
                    <span className={cn("flex-1 bg-card-border", stackTeams ? "h-px @lg:h-auto @lg:w-px" : "w-px")} />
                  </div>
                )}
                <div
                  className="grid flex-1 gap-1.5 [grid-template-columns:repeat(var(--cols),minmax(0,1fr))]"
                  style={{ "--cols": team.players.length } as React.CSSProperties}
                >
                  {team.players.map((p) => (
                    <ArtTile
                      key={p.id}
                      participant={p}
                      isYou={user?.id === p.id}
                      isEnemy={false}
                      showDelta={seatDeltas}
                    />
                  ))}
                </div>
              </Fragment>
            ))}
          </div>
        ) : (
          // One row of portrait tiles; on a narrow card 5 or 6 players wrap into rows of 3
          <div
            className="grid gap-1.5 [grid-template-columns:repeat(var(--narrow),minmax(0,1fr))] @lg:[grid-template-columns:repeat(var(--wide),minmax(0,1fr))]"
            style={{ "--narrow": narrowCols, "--wide": participants.length } as React.CSSProperties}
          >
            {participants.map((p) => (
              <ArtTile
                key={p.id}
                participant={p}
                isYou={user?.id === p.id}
                isEnemy={isEnemyOf(p, user)}
                showDelta={seatDeltas}
              />
            ))}
          </div>
        )}
      </Card>
    </Link>
  );
}
