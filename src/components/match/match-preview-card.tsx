import Link from "next/link";
import { Card } from "@/components/ui/card";
import { ColorIdentity, RatingDelta } from "@/components/ui";
import { CommanderArt } from "@/components/ui/commander-art";
import { cn } from "@/lib/utils";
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
  ffa: "FFA",
  pentagram: "Pentagram",
};

function isTeamFormat(formatSlug: FormatSlug): boolean {
  return formatSlug === "1v1" || formatSlug === "2v2" || formatSlug === "3v3";
}

/** Seat order for Pentagram, team order for team formats, logged order otherwise */
function orderParticipants(match: MatchCardData): ParticipantDisplayInfo[] {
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

function isEnemyOf(
  participant: ParticipantDisplayInfo,
  user: ParticipantDisplayInfo | null,
): boolean {
  const data = user?.participantData;
  if (!data || data.format !== "pentagram") return false;
  return (data as ParticipantDataPentagram).targetParticipantIds.includes(participant.id);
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
}

function ArtTile({ participant, isYou, isEnemy }: ArtTileProps) {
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
  const format = FORMAT_SHORT[match.formatSlug] ?? match.formatName;
  const narrowCols = participants.length <= 4 ? participants.length : 3;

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
        {/* One row of portrait tiles; on a narrow card 5 or 6 players wrap into rows of 3 */}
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
            />
          ))}
        </div>
      </Card>
    </Link>
  );
}
