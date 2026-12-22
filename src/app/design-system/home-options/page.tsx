import { Card } from "@/components/ui/card";
import { CommanderArt } from "@/components/ui/commander-art";
import { ColorIdentity as Pips } from "@/components/ui/mana-pip";
import { RatingDelta } from "@/components/ui/rating-delta";
import { MatchPreviewCard } from "@/components/match/match-preview-card";
import { RatingHistoryChart, type RatingSeries } from "@/components/features/rating-history-chart";
import { cn } from "@/lib/utils";
import { ordinal, rankClass } from "@/lib/rank";
import type { ColorIdentity, MatchCardData, ParticipantDisplayInfo } from "@/types";

/**
 * Signed-in home page options with more stats, built from real components
 * and made-up data, for review before one is built. Not linked from the app.
 */

// ---------------------------------------------------------------------------
// Made-up data
// ---------------------------------------------------------------------------

function series(name: string, color: string, start: number, deltas: number[]): RatingSeries {
  let rating = start;
  const day0 = Date.UTC(2026, 8, 20);
  return {
    name,
    color,
    points: deltas.map((d, i) => {
      rating += d;
      return { playedAt: new Date(day0 + i * 3 * 86_400_000).toISOString().slice(0, 10), rating };
    }),
  };
}

const THURSDAY = series("Thursday pod", "#aa28d8", 1000, [
  14, -9, 22, 18, -12, 9, 25, -8, -15, 20, 12, -6, 17, 21, -10, 8, 15, -14, 19, 11, -7, 16, 13, -9, 24, 10, -5, 18,
]);
const LEAGUE = series("LGS league", "#3d8bfd", 1000, [
  -12, -8, 16, -10, 20, 9, -14, 12, 15, -6, 8, -11, 14, 10, -9, 7, 12, -4, 9, -13, 11, 6, -8, 13, 5, -7, 10, 4,
]);
const LUNCH = series("Work lunch", "#d4a72c", 1000, [
  10, -14, -9, 12, 8, -11, 6, 15, -10, -6, 9, 13, -8, 7, -12, 11, 5, -9, 8, 6, -5, 10, -7, 9, 4, -6, 8, 3,
]);
const ALL_SERIES = [THURSDAY, LEAGUE, LUNCH];

const last = (s: RatingSeries) => s.points[s.points.length - 1].rating;
const change30 = (s: RatingSeries) => last(s) - s.points[s.points.length - 11].rating;

const PODS = [
  { series: THURSDAY, rank: 1, of: 6, games: 28, winRate: 39 },
  { series: LEAGUE, rank: 3, of: 14, games: 28, winRate: 32 },
  { series: LUNCH, rank: 2, of: 4, games: 28, winRate: 29 },
];

const FORM: ("W" | "L")[] = ["W", "L", "W", "W", "L", "L", "W", "L", "W", "W"];

const COMMANDERS = [
  { name: "Atraxa, Praetors' Voice", colors: ["W", "U", "B", "G"] as ColorIdentity, games: 34, winRate: 41, delta: 86 },
  { name: "Krenko, Mob Boss", colors: ["R"] as ColorIdentity, games: 26, winRate: 35, delta: 31 },
  { name: "Yuriko, the Tiger's Shadow", colors: ["U", "B"] as ColorIdentity, games: 24, winRate: 25, delta: -18 },
];

function seat(
  name: string,
  commander: string,
  colors: ColorIdentity,
  opts: { won?: boolean; delta?: number } = {},
): ParticipantDisplayInfo {
  return {
    id: `seat-${name}`,
    userId: `user-${name}`,
    name,
    username: name.toLowerCase(),
    avatarUrl: null,
    isRegistered: true,
    isConfirmed: true,
    participantStatus: "confirmed",
    deck: { id: `deck-${name}`, commanderName: commander, partnerName: null, deckName: null, colorIdentity: colors, bracket: 2 },
    guestCommanderName: null,
    team: null,
    isWinner: Boolean(opts.won),
    ratingDelta:
      opts.delta !== undefined
        ? { before: 1100, after: 1100 + opts.delta, delta: opts.delta, isPositive: opts.delta >= 0 }
        : null,
    participantData: null,
  };
}

function game(id: string, seats: ParticipantDisplayInfo[]): MatchCardData {
  return {
    id,
    formatName: "Free for All",
    formatSlug: "ffa",
    playedAt: "2026-12-18T20:00:00Z",
    participantCount: seats.length,
    confirmedCount: seats.length,
    winnerNames: seats.filter((p) => p.isWinner).map((p) => p.name),
    isFullyConfirmed: true,
    locksAt: "2026-12-20T20:00:00Z",
    isLocked: false,
    podName: "Thursday pod",
    participants: seats,
    userParticipant: seats.find((s) => s.userId === "user-Phoenix") ?? null,
  };
}

const GAMES: MatchCardData[] = [
  game("g1", [
    seat("Phoenix", "Atraxa, Praetors' Voice", ["W", "U", "B", "G"], { won: true, delta: 18 }),
    seat("Nightfall", "Teysa Karlov", ["W", "B"]),
    seat("Ember", "Krenko, Mob Boss", ["R"]),
    seat("Verdant", "Kinnan, Bonder Prodigy", ["U", "G"]),
  ]),
  game("g2", [
    seat("Phoenix", "Krenko, Mob Boss", ["R"], { delta: -5 }),
    seat("Nightfall", "Edgar Markov", ["W", "B", "R"], { won: true }),
    seat("Verdant", "Yuriko, the Tiger's Shadow", ["U", "B"]),
  ]),
];

// ---------------------------------------------------------------------------
// Building blocks
// ---------------------------------------------------------------------------

function Label({ children }: { children: React.ReactNode }) {
  return <p className="text-xs font-semibold text-text-3">{children}</p>;
}

function Kpi({
  label,
  value,
  delta,
  sub,
  spark,
}: {
  label: string;
  value: string;
  delta?: number;
  sub?: string;
  spark?: RatingSeries;
}) {
  return (
    <Card className="p-4">
      <Label>{label}</Label>
      <div className="mt-1 flex items-baseline gap-2">
        <span className="font-display text-2xl font-bold tabular-nums text-text-1">{value}</span>
        {delta !== undefined && <RatingDelta delta={delta} size="sm" className="font-semibold" />}
      </div>
      {sub && <p className="mt-0.5 text-xs text-text-3">{sub}</p>}
      {spark && (
        <div className="mt-2 h-8">
          <RatingHistoryChart series={[spark]} height={32} sparkline />
        </div>
      )}
    </Card>
  );
}

function Form({ results, size = "md" }: { results: ("W" | "L")[]; size?: "sm" | "md" }) {
  return (
    <div className="flex gap-1">
      {results.map((r, i) => (
        <span
          key={i}
          className={cn(
            "flex items-center justify-center rounded font-display font-bold",
            size === "md" ? "h-7 w-7 text-xs" : "h-5 w-5 text-[10px]",
            r === "W" ? "bg-win/20 text-win" : "bg-loss/15 text-loss",
          )}
        >
          {r}
        </span>
      ))}
    </div>
  );
}

function ChartCard({ title = "Rating" }: { title?: string }) {
  return (
    <Card className="p-4">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <h2 className="font-display text-lg font-bold text-text-1">{title}</h2>
        <div className="flex flex-wrap gap-3">
          {ALL_SERIES.map((s) => (
            <span key={s.name} className="flex items-center gap-1.5 text-xs text-text-2">
              <span className="h-2 w-2 rounded-full" style={{ background: s.color }} />
              {s.name}
            </span>
          ))}
        </div>
        <div className="flex gap-1 rounded-md border border-card-border p-0.5 text-xs">
          {["30D", "90D", "All"].map((p, i) => (
            <span
              key={p}
              className={cn("rounded px-2 py-0.5", i === 1 ? "bg-bg-raised text-text-1" : "text-text-3")}
            >
              {p}
            </span>
          ))}
        </div>
      </div>
      <RatingHistoryChart series={ALL_SERIES} height={220} />
    </Card>
  );
}

function PodRows({ withSpark = false }: { withSpark?: boolean }) {
  return (
    <Card className="divide-y divide-card-border overflow-hidden">
      {PODS.map((pod) => (
        <div key={pod.series.name} className="flex items-center gap-3 px-4 py-3">
          <span className="h-8 w-1 shrink-0 rounded-full" style={{ background: pod.series.color }} />
          <div className="min-w-0 flex-1">
            <p className="truncate font-bold text-text-1">{pod.series.name}</p>
            <p className="text-xs text-text-3">
              <span className={cn("font-display font-bold", rankClass(pod.rank))}>{ordinal(pod.rank)}</span> of{" "}
              {pod.of}
            </p>
          </div>
          {withSpark && (
            <div className="hidden h-8 w-20 shrink-0 sm:block">
              <RatingHistoryChart series={[pod.series]} height={32} sparkline />
            </div>
          )}
          <div className="w-12 shrink-0 text-right">
            <p className="font-display text-sm font-semibold tabular-nums text-text-1">{pod.winRate}%</p>
            <p className="text-xs text-text-3">WR</p>
          </div>
          <div className="w-16 shrink-0 text-right">
            <p className="font-display text-xl font-bold tabular-nums text-text-1">{last(pod.series).toLocaleString()}</p>
            <RatingDelta delta={change30(pod.series)} size="sm" className="font-semibold" />
          </div>
        </div>
      ))}
    </Card>
  );
}

function CommanderTiles() {
  return (
    <div className="grid grid-cols-3 gap-2">
      {COMMANDERS.map((c) => (
        <div key={c.name} className="min-w-0 space-y-1">
          <CommanderArt commanderName={c.name} className="h-32 w-full sm:h-40">
            <Pips colors={c.colors} size="sm" className="mb-0.5" />
            <p className="truncate text-xs font-semibold text-white drop-shadow">{c.name}</p>
          </CommanderArt>
          <div className="flex items-baseline justify-between px-0.5 text-xs">
            <span className="font-display font-semibold text-text-1">{c.winRate}% WR</span>
            <span className="text-text-3">{c.games} games</span>
          </div>
        </div>
      ))}
    </div>
  );
}

function SectionTitle({ children }: { children: React.ReactNode }) {
  return <h2 className="mb-3 text-label text-text-2">{children}</h2>;
}

function Games() {
  return (
    <div>
      <SectionTitle>Recent games</SectionTitle>
      <div className="space-y-3">
        {GAMES.map((g) => (
          <MatchPreviewCard key={g.id} match={g} showElo showPod />
        ))}
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Options
// ---------------------------------------------------------------------------

/** A: rating chart and stat tiles lead the main column; pods stay in the sidebar */
function OptionA() {
  return (
    <div className="grid grid-cols-1 gap-8 lg:grid-cols-[minmax(0,1fr)_380px] lg:items-start">
      <div className="space-y-6">
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <Kpi label="Best rating" value={last(THURSDAY).toLocaleString()} delta={change30(THURSDAY)} sub="Thursday pod" />
          <Kpi label="Games" value="84" sub="last 90 days" />
          <Kpi label="Win rate" value="33%" sub="28W 56L" />
          <Kpi label="Streak" value="W2" sub="best W4" />
        </div>
        <ChartCard />
        <Games />
      </div>
      <aside className="space-y-6">
        <div>
          <SectionTitle>Your pods</SectionTitle>
          <PodRows />
        </div>
        <div>
          <SectionTitle>Last 10</SectionTitle>
          <Card className="p-4">
            <Form results={FORM} size="sm" />
          </Card>
        </div>
      </aside>
    </div>
  );
}

/** B: a player banner over your main commander's art, then two columns */
function OptionB() {
  return (
    <div className="space-y-8">
      <CommanderArt commanderName="Atraxa, Praetors' Voice" className="h-auto w-full rounded-xl">
        <div className="grid gap-6 p-4 sm:p-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)] lg:items-end">
          <div className="space-y-4">
            <div>
              <p className="font-display text-3xl font-bold text-white drop-shadow">Phoenix</p>
              <Pips colors={["W", "U", "B", "G"]} size="sm" className="mt-1" />
            </div>
            <div className="flex flex-wrap items-end gap-6">
              <div>
                <p className="text-xs font-semibold text-white/70">Thursday pod</p>
                <p className="flex items-baseline gap-2">
                  <span className="font-display text-5xl font-bold tabular-nums text-white">
                    {last(THURSDAY).toLocaleString()}
                  </span>
                  <RatingDelta delta={change30(THURSDAY)} size="md" className="font-semibold" />
                </p>
              </div>
              <div>
                <p className="font-display text-2xl font-bold text-gold">1st</p>
                <p className="text-xs text-white/70">of 6</p>
              </div>
              <div>
                <p className="font-display text-2xl font-bold tabular-nums text-white">33%</p>
                <p className="text-xs text-white/70">WR</p>
              </div>
              <div>
                <p className="font-display text-2xl font-bold tabular-nums text-white">84</p>
                <p className="text-xs text-white/70">games</p>
              </div>
            </div>
            <Form results={FORM} />
          </div>
          <div className="rounded-lg bg-black/40 p-3 backdrop-blur-sm">
            <RatingHistoryChart series={ALL_SERIES} height={180} />
          </div>
        </div>
      </CommanderArt>
      <div className="grid grid-cols-1 gap-8 lg:grid-cols-[minmax(0,1fr)_380px] lg:items-start">
        <Games />
        <aside>
          <SectionTitle>Your pods</SectionTitle>
          <PodRows withSpark />
        </aside>
      </div>
    </div>
  );
}

/** C: a dashboard grid: tiles with trends, chart beside top commanders, then games */
function OptionC() {
  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Kpi label="Thursday pod" value={last(THURSDAY).toLocaleString()} delta={change30(THURSDAY)} spark={THURSDAY} />
        <Kpi label="LGS league" value={last(LEAGUE).toLocaleString()} delta={change30(LEAGUE)} spark={LEAGUE} />
        <Kpi label="Work lunch" value={last(LUNCH).toLocaleString()} delta={change30(LUNCH)} spark={LUNCH} />
        <Card className="p-4">
          <Label>Last 10</Label>
          <p className="mt-1 font-display text-2xl font-bold tabular-nums text-text-1">6-4</p>
          <div className="mt-2">
            <Form results={FORM} size="sm" />
          </div>
        </Card>
      </div>
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
        <ChartCard />
        <div>
          <SectionTitle>Top commanders</SectionTitle>
          <CommanderTiles />
        </div>
      </div>
      <Games />
    </div>
  );
}

export default function HomeOptionsPage() {
  const options = [
    { id: "a", title: "A. Chart first", body: <OptionA /> },
    { id: "b", title: "B. Player banner", body: <OptionB /> },
    { id: "c", title: "C. Dashboard grid", body: <OptionC /> },
  ];
  return (
    <div className="space-y-16">
      {options.map((o) => (
        <section key={o.id} data-testid={`home-option-${o.id}`} className="space-y-4">
          <p className="font-display text-sm font-bold text-accent">{o.title}</p>
          {o.body}
        </section>
      ))}
    </div>
  );
}
