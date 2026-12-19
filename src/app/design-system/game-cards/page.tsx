import { MatchPreviewCard } from "@/components/match/match-preview-card";
import type { ColorIdentity, FormatSlug, MatchCardData, ParticipantDisplayInfo } from "@/types";

/**
 * The real game card with mock games: free-for-all, team formats and guests
 * without a commander, from 2 to 6 players, at the desktop column width and
 * at phone width. Used to review the card's layout. Not linked from the app.
 */

type SeatSpec = {
  name: string;
  commander?: string;
  colors?: ColorIdentity;
  team?: string;
  won?: boolean;
  you?: boolean;
};

const DENIS = { name: "Denis", commander: "Atraxa, Praetors' Voice", colors: ["W", "U", "B", "G"] as ColorIdentity };
const MIA = { name: "Mia", commander: "Krenko, Mob Boss", colors: ["R"] as ColorIdentity };
const JUSTIN = { name: "Justin", commander: "Edgar Markov", colors: ["W", "B", "R"] as ColorIdentity };
const LEO = { name: "Leo", commander: "Yuriko, the Tiger's Shadow", colors: ["U", "B"] as ColorIdentity };
const SAM = { name: "Sam", commander: "Kinnan, Bonder Prodigy", colors: ["U", "G"] as ColorIdentity };
const AVA = { name: "Ava", commander: "Teysa Karlov", colors: ["W", "B"] as ColorIdentity };

function seat(spec: SeatSpec, i: number): ParticipantDisplayInfo {
  return {
    id: `seat-${i}-${spec.name}`,
    userId: spec.commander ? `user-${spec.name}` : null,
    name: spec.name,
    username: spec.commander ? spec.name.toLowerCase() : null,
    avatarUrl: null,
    isRegistered: Boolean(spec.commander),
    isConfirmed: true,
    participantStatus: "confirmed",
    deck: spec.commander
      ? {
          id: `deck-${spec.name}`,
          commanderName: spec.commander,
          partnerName: null,
          deckName: null,
          colorIdentity: spec.colors ?? [],
          bracket: 2,
        }
      : null,
    guestCommanderName: null,
    team: spec.team ?? null,
    isWinner: Boolean(spec.won),
    ratingDelta: null,
    participantData: null,
  };
}

function game(id: string, formatSlug: FormatSlug, formatName: string, delta: number, specs: SeatSpec[]): MatchCardData {
  const participants = specs.map(seat);
  const you = participants[specs.findIndex((s) => s.you)] ?? null;
  if (you) {
    you.ratingDelta = { before: 1000, after: 1000 + delta, delta, isPositive: delta >= 0 };
  }
  return {
    id,
    formatName,
    formatSlug,
    playedAt: "2026-12-18T20:00:00Z",
    participantCount: participants.length,
    confirmedCount: participants.length,
    winnerNames: participants.filter((p) => p.isWinner).map((p) => p.name),
    isFullyConfirmed: true,
    locksAt: "2026-12-20T20:00:00Z",
    isLocked: false,
    podName: "Thursday pod",
    participants,
    userParticipant: you,
  };
}

const GAMES: { label: string; match: MatchCardData }[] = [
  {
    label: "FFA, 3 players",
    match: game("ffa3", "ffa", "Free For All", -16, [{ ...DENIS, you: true }, MIA, { ...JUSTIN, won: true }]),
  },
  {
    label: "1v1",
    match: game("1v1", "1v1", "1v1", 18, [
      { ...DENIS, you: true, won: true, team: "A" },
      { ...MIA, team: "B" },
    ]),
  },
  {
    label: "3v3, guests without commanders",
    match: game("3v3", "3v3", "3v3", -5, [
      { ...DENIS, you: true, team: "A" },
      { name: "Marlon", team: "A" },
      { name: "Abdiel", team: "A" },
      { name: "Marcel", team: "B", won: true },
      { name: "Douglas", team: "B", won: true },
      { name: "Justin", team: "B", won: true },
    ]),
  },
  {
    label: "FFA, 6 players",
    match: game("ffa6", "ffa", "Free For All", 31, [{ ...DENIS, you: true, won: true }, MIA, JUSTIN, LEO, SAM, AVA]),
  },
];

export default function GameCardsPage() {
  return (
    <main className="mx-auto max-w-6xl space-y-10 p-6">
      <h1 className="font-display text-2xl font-bold text-text-1">Game cards</h1>
      {GAMES.map(({ label, match }) => (
        <section key={match.id} data-option={match.id} className="space-y-3">
          <h2 className="text-label text-text-2">{label}</h2>
          <div className="flex flex-wrap items-start gap-6">
            <div className="w-[728px] max-w-full">
              <MatchPreviewCard match={match} showElo />
            </div>
            <div className="w-[358px] max-w-full">
              <MatchPreviewCard match={match} showElo />
            </div>
          </div>
        </section>
      ))}
    </main>
  );
}
