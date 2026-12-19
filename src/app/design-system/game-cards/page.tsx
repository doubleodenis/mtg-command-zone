import { ColorIdentity, RatingDelta } from "@/components/ui";
import { CommanderArt } from "@/components/ui/commander-art";
import { MetaBadge } from "@/components/match/match-preview-card";
import { cn } from "@/lib/utils";

/**
 * Prototype layouts for the game card, side by side, for choosing one.
 * Each option renders 3 to 6 players at the desktop column width and at
 * phone width. Cards size themselves with container queries, so the same
 * card works in a wide column, a narrow sidebar or on a phone.
 * Not linked from the app.
 */

type Color = "W" | "U" | "B" | "R" | "G";
type Seat = { name: string; commander: string; colors: Color[]; won?: boolean; you?: boolean };
type Game = { seats: Seat[]; delta: number; format: string; pod: string; date: string };

const POOL: Omit<Seat, "won" | "you">[] = [
  { name: "Denis", commander: "Atraxa, Praetors' Voice", colors: ["W", "U", "B", "G"] },
  { name: "Mia", commander: "Krenko, Mob Boss", colors: ["R"] },
  { name: "Justin", commander: "Edgar Markov", colors: ["W", "B", "R"] },
  { name: "Leo", commander: "Yuriko, the Tiger's Shadow", colors: ["U", "B"] },
  { name: "Sam", commander: "Kinnan, Bonder Prodigy", colors: ["U", "G"] },
  { name: "Ava", commander: "Teysa Karlov", colors: ["W", "B"] },
];

function game(players: number, winner: number, delta: number): Game {
  return {
    seats: POOL.slice(0, players).map((s, i) => ({ ...s, you: i === 0, won: i === winner })),
    delta,
    format: players === 5 ? "Pentagram" : "FFA",
    pod: "Thursday pod",
    date: "Dec 18",
  };
}

const GAMES: Game[] = [game(3, 2, -16), game(4, 0, 24), game(5, 3, -9), game(6, 0, 31)];

// ---------------------------------------------------------------------------
// Shared pieces
// ---------------------------------------------------------------------------

/**
 * The art row. One row of portrait tiles while there's room; on a narrow
 * card, 5 or 6 players wrap into rows of 3.
 */
function Tiles({ seats, className, tall = true }: { seats: Seat[]; className?: string; tall?: boolean }) {
  const narrowCols = seats.length <= 4 ? seats.length : 3;
  return (
    <div
      className={cn(
        "grid gap-1.5 [grid-template-columns:repeat(var(--narrow),minmax(0,1fr))] @lg:[grid-template-columns:repeat(var(--wide),minmax(0,1fr))]",
        className,
      )}
      style={{ "--narrow": narrowCols, "--wide": seats.length } as React.CSSProperties}
    >
      {seats.map((seat) => (
        <Tile key={seat.name} seat={seat} className={tall ? "h-36 @lg:h-52" : "h-28 @lg:h-36"} />
      ))}
    </div>
  );
}

function Tile({ seat, className, tags = true }: { seat: Seat; className?: string; tags?: boolean }) {
  return (
    <div
      className={cn(
        "relative min-w-0 rounded-md",
        seat.won ? "ring-2 ring-win" : seat.you ? "ring-2 ring-accent-fill" : "ring-1 ring-card-border",
      )}
    >
      <CommanderArt commanderName={seat.commander} className={cn("w-full", className)}>
        <div className="flex items-center gap-1">
          <ColorIdentity colors={seat.colors} size="sm" className="shrink-0" />
        </div>
        <p className="truncate text-xs font-semibold text-white drop-shadow">{seat.name}</p>
        <p className="truncate text-[11px] text-white/75">{seat.commander}</p>
      </CommanderArt>
      {tags && (seat.won || seat.you) && (
        <div className="absolute left-1 top-1 flex gap-1">
          {seat.won && <span className="rounded bg-win px-1 text-[10px] font-bold leading-4 text-black">Won</span>}
          {seat.you && <span className="rounded bg-accent-fill px-1 text-[10px] font-bold leading-4 text-white">You</span>}
        </div>
      )}
    </div>
  );
}

function Delta({ value, className }: { value: number; className?: string }) {
  return <RatingDelta delta={value} size="lg" className={cn("font-display font-bold", className)} />;
}

function Shell({ children, className }: { children: React.ReactNode; className?: string }) {
  return (
    <div className="@container">
      <div className={cn("rounded-lg border border-card-border bg-card p-3", className)}>{children}</div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Option A: side rail
// ---------------------------------------------------------------------------

function SideRail({ g }: { g: Game }) {
  return (
    <Shell>
      <div className="mb-2 flex items-center justify-between gap-2 @lg:hidden">
        <div className="flex flex-wrap gap-1.5">
          <MetaBadge>{g.format}</MetaBadge>
          <MetaBadge>{g.seats.length}P</MetaBadge>
          <MetaBadge>{g.pod}</MetaBadge>
        </div>
        <Delta value={g.delta} className="text-lg" />
      </div>
      <div className="flex gap-3">
        <Tiles seats={g.seats} className="min-w-0 flex-1" />
        <div className="hidden w-28 shrink-0 flex-col items-end justify-center gap-2 border-l border-card-border pl-3 @lg:flex">
          <Delta value={g.delta} className="text-3xl" />
          <div className="flex flex-wrap justify-end gap-1">
            <MetaBadge>{g.format}</MetaBadge>
            <MetaBadge>{g.seats.length}P</MetaBadge>
          </div>
          <span className="max-w-full truncate text-xs text-text-2">{g.pod}</span>
          <span className="text-xs text-text-3">{g.date}</span>
        </div>
      </div>
      <p className="mt-1.5 text-xs text-text-3 @lg:hidden">{g.date}</p>
    </Shell>
  );
}

// ---------------------------------------------------------------------------
// Option B: scoreboard header
// ---------------------------------------------------------------------------

function ScoreboardHeader({ g }: { g: Game }) {
  return (
    <Shell>
      <div className="mb-3 flex items-center gap-3">
        <Delta value={g.delta} className="text-2xl @lg:text-3xl" />
        <div className="flex min-w-0 flex-1 flex-wrap items-center gap-1.5">
          <MetaBadge>{g.format}</MetaBadge>
          <MetaBadge>{g.seats.length}P</MetaBadge>
          <MetaBadge className="hidden @md:inline-flex">{g.pod}</MetaBadge>
        </div>
        <span className="shrink-0 text-xs text-text-3">{g.date}</span>
      </div>
      <Tiles seats={g.seats} />
    </Shell>
  );
}

// ---------------------------------------------------------------------------
// Option C: result edge and footer
// ---------------------------------------------------------------------------

function ResultEdge({ g }: { g: Game }) {
  return (
    <Shell className={cn("border-l-4", g.delta >= 0 ? "border-l-win" : "border-l-loss")}>
      <Tiles seats={g.seats} />
      <div className="mt-3 flex items-center gap-2">
        <MetaBadge>{g.format}</MetaBadge>
        <MetaBadge>{g.seats.length}P</MetaBadge>
        <span className="hidden truncate text-xs text-text-2 @md:inline">{g.pod}</span>
        <span className="text-xs text-text-3">{g.date}</span>
        <Delta value={g.delta} className="ml-auto text-2xl" />
      </div>
    </Shell>
  );
}

// ---------------------------------------------------------------------------
// Option D: your seat first
// ---------------------------------------------------------------------------

function YourSeat({ g }: { g: Game }) {
  const you = g.seats.find((s) => s.you)!;
  const others = g.seats.filter((s) => !s.you);
  const cols = others.length <= 2 ? others.length : others.length <= 4 ? 2 : 3;
  return (
    <Shell>
      <div className="flex gap-3">
        <div className="w-28 shrink-0 @lg:w-40">
          <Tile seat={you} className="h-40 @lg:h-56" />
        </div>
        <div className="flex min-w-0 flex-1 flex-col gap-2">
          <div className="flex items-start justify-between gap-2">
            <div className="flex flex-wrap gap-1.5">
              <MetaBadge>{g.format}</MetaBadge>
              <MetaBadge>{g.seats.length}P</MetaBadge>
              <MetaBadge className="hidden @lg:inline-flex">{g.pod}</MetaBadge>
            </div>
            <Delta value={g.delta} className="text-2xl @lg:text-3xl" />
          </div>
          <div
            className="grid flex-1 gap-1.5"
            style={{ gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))` }}
          >
            {others.map((seat) => (
              <Tile key={seat.name} seat={seat} className="h-full min-h-14" />
            ))}
          </div>
          <span className="text-xs text-text-3">{g.date}</span>
        </div>
      </div>
    </Shell>
  );
}

// ---------------------------------------------------------------------------
// Page
// ---------------------------------------------------------------------------

const OPTIONS = [
  { id: "a", title: "A. Side rail", Card: SideRail },
  { id: "b", title: "B. Scoreboard header", Card: ScoreboardHeader },
  { id: "c", title: "C. Result edge and footer", Card: ResultEdge },
  { id: "d", title: "D. Your seat first", Card: YourSeat },
];

export default function GameCardOptionsPage() {
  return (
    <main className="mx-auto w-full max-w-6xl space-y-12 px-4 py-8">
      {OPTIONS.map(({ id, title, Card }) => (
        <section key={id} id={`option-${id}`} data-option={id} className="space-y-4">
          <h2 className="font-display text-xl font-bold text-text-1">{title}</h2>
          <div className="flex items-start gap-8">
            <div className="w-[728px] shrink-0 space-y-3">
              <p className="text-xs text-text-3">Desktop column, 728px</p>
              {GAMES.map((g) => (
                <Card key={g.seats.length} g={g} />
              ))}
            </div>
            <div className="w-[358px] shrink-0 space-y-3">
              <p className="text-xs text-text-3">Phone, 358px</p>
              {GAMES.map((g) => (
                <Card key={g.seats.length} g={g} />
              ))}
            </div>
          </div>
        </section>
      ))}
    </main>
  );
}
