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

  return (
    <div
      className={cn(
        "relative min-w-0 flex-1 rounded-md",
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
        className="h-36 w-full sm:h-52"
      >
        <p className="truncate text-xs font-semibold text-white drop-shadow">
          {participant.name}
        </p>
        {commanderName && (
          <p className="truncate text-[11px] text-white/75">{commanderName}</p>
        )}
      </CommanderArt>
      {participant.deck?.colorIdentity && participant.deck.colorIdentity.length > 0 && (
        <div className="absolute right-1 top-1 rounded bg-black/45 px-1 py-0.5 backdrop-blur-sm">
          <ColorIdentity colors={participant.deck.colorIdentity} size="sm" />
        </div>
      )}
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
 * A game as a row of commander art: winner outlined in green, your deck in
 * purple, format and player count as badges, your rating change on the right.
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

  return (
    <Link href={`/match/${match.id}`} className={cn("block", className)}>
      <Card className="p-3 transition-colors hover:border-card-border-hi">
        <div className="mb-2 flex items-center justify-between gap-2">
          <div className="flex min-w-0 flex-wrap items-center gap-1.5">
            {showPod && match.podName && <MetaBadge>{match.podName}</MetaBadge>}
            <MetaBadge>{FORMAT_SHORT[match.formatSlug] ?? match.formatName}</MetaBadge>
            <MetaBadge>{match.participantCount}P</MetaBadge>
            {user && (
              <MetaBadge
                className={cn(
                  "sm:hidden",
                  user.isWinner ? "border-win-ring text-win" : "border-loss-ring text-loss",
                )}
              >
                {user.isWinner ? "Win" : "Loss"}
              </MetaBadge>
            )}
          </div>
          {delta !== null && (
            <RatingDelta delta={delta} size="sm" className="font-display text-base font-bold sm:hidden" />
          )}
          <span className={cn("shrink-0 text-xs text-text-3", delta !== null && "hidden sm:inline")}>
            {formatShortDate(match.playedAt)}
          </span>
        </div>
        <div className="flex items-stretch gap-3">
          <div className="flex min-w-0 flex-1 gap-1.5">
            {participants.map((p) => (
              <ArtTile
                key={p.id}
                participant={p}
                isYou={user?.id === p.id}
                isEnemy={isEnemyOf(p, user)}
              />
            ))}
          </div>
          {user && (
            <div className="hidden w-24 shrink-0 flex-col items-end justify-center gap-0.5 border-l border-card-border pl-3 sm:flex">
              <span className={cn("font-display text-sm font-bold", user.isWinner ? "text-win" : "text-loss")}>
                {user.isWinner ? "Win" : "Loss"}
              </span>
              {delta !== null && (
                <>
                  <RatingDelta delta={delta} size="lg" className="font-display text-2xl font-bold" />
                  <span className="text-xs text-text-3">rating</span>
                </>
              )}
            </div>
          )}
        </div>
        {delta !== null && (
          <p className="mt-1.5 text-xs text-text-3 sm:hidden">{formatShortDate(match.playedAt)}</p>
        )}
      </Card>
    </Link>
  );
}
