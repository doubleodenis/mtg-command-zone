"use client";

import { useState } from "react";
import Link from "next/link";
import { Card } from "@/components/ui/card";
import { RatingDelta } from "@/components/ui/rating-delta";
import {
  RatingHistoryChart,
  type RatingSeries,
} from "@/components/features/rating-history-chart";
import {
  changeSince,
  windowPoints,
  type GameResult,
} from "@/lib/rating-timeline";
import { ordinal, rankClass } from "@/lib/rank";
import { cn } from "@/lib/utils";

const RANGES = [
  { label: "30D", days: 30 },
  { label: "90D", days: 90 },
  { label: "All", days: null },
] as const;

type Range = (typeof RANGES)[number]["label"];

export type BannerPod = {
  id: string;
  name: string;
  rating: number;
  rank: number | null;
  rankedCount: number;
  winRate: number;
  gamesPlayed: number;
};

type PlayerBannerProps = {
  playerName: string;
  /** The pod the player has played most, shown up front */
  pod: BannerPod;
  /** One line per pod; the featured pod's line is the one named pod.name */
  series: RatingSeries[];
  /** Latest results across all pods, newest first */
  form: GameResult[];
  /** When the page was rendered; lines run flat to here */
  now: string;
};

function sinceIso(now: string, days: number | null): string | null {
  if (days === null) return null;
  return new Date(new Date(now).getTime() - days * 86_400_000).toISOString();
}

/** Last results as W/L squares, newest on the right */
export function FormStrip({ results }: { results: GameResult[] }) {
  return (
    <div className="flex gap-1" aria-label="Last results, oldest first">
      {[...results].reverse().map((r, i) => (
        <span
          key={i}
          className={cn(
            "font-display flex h-7 w-7 items-center justify-center rounded text-xs font-bold",
            r === "W" ? "bg-win/20 text-win" : "bg-loss/15 text-loss",
          )}
        >
          {r}
        </span>
      ))}
    </div>
  );
}

/**
 * Home page player card: the most-played pod's rating, change over the
 * chosen range, rank, WR and games, recent form, and every pod's rating
 * over time. The range applies to both the change and the chart.
 */
export function PlayerBanner({
  playerName,
  pod,
  series,
  form,
  now,
}: PlayerBannerProps) {
  const [range, setRange] = useState<Range>("90D");
  const since = sinceIso(
    now,
    RANGES.find((r) => r.label === range)?.days ?? null,
  );

  const featured = series.find((s) => s.name === pod.name);
  const change = featured ? changeSince(featured.points, since) : null;
  const shown = series
    .map((s) => ({ ...s, points: windowPoints(s.points, since, now) }))
    .filter((s) => s.points.length > 0);

  return (
    <Card className="from-accent-fill/15 via-card to-card overflow-hidden bg-linear-to-br p-4 sm:p-6">
      <div className="grid grid-cols-[minmax(0,1fr)] gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)] lg:items-end">
        <div className="min-w-0 space-y-4">
          <p className="font-display text-text-1 text-3xl font-bold">
            {playerName}
          </p>
          <div className="flex flex-wrap items-end gap-x-5 gap-y-3 sm:gap-x-6">
            <div>
              <Link
                href={`/collections/${pod.id}`}
                className="text-accent hover:text-accent-fill text-xs font-semibold transition-colors"
              >
                {pod.name}
              </Link>
              <p className="flex items-baseline gap-2">
                <span className="font-display text-text-1 text-5xl font-bold tabular-nums">
                  {pod.rating.toLocaleString()}
                </span>
                {change !== null && (
                  <RatingDelta
                    delta={change}
                    size="md"
                    className="font-semibold"
                  />
                )}
              </p>
            </div>
            <div>
              <p
                className={cn(
                  "font-display text-2xl font-bold",
                  pod.rank ? rankClass(pod.rank) : "text-text-3",
                )}
              >
                {pod.rank ? ordinal(pod.rank) : "–"}
              </p>
              <p className="text-text-3 text-xs">
                {pod.rank ? `of ${pod.rankedCount}` : "unranked"}
              </p>
            </div>
            <div>
              <p className="font-display text-text-1 text-2xl font-bold tabular-nums">
                {pod.winRate}%
              </p>
              <p className="text-text-3 text-xs">WR</p>
            </div>
            <div>
              <p className="font-display text-text-1 text-2xl font-bold tabular-nums">
                {pod.gamesPlayed}
              </p>
              <p className="text-text-3 text-xs">
                {pod.gamesPlayed === 1 ? "game" : "games"}
              </p>
            </div>
          </div>
          {form.length > 0 && <FormStrip results={form} />}
        </div>

        <div className="border-card-border bg-bg-base/40 min-w-0 rounded-lg border p-3">
          <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
            <div className="flex min-w-0 flex-wrap gap-x-3 gap-y-1">
              {series.map((s) => (
                <span
                  key={s.name}
                  className="text-text-2 flex min-w-0 items-center gap-1.5 text-xs"
                >
                  <span
                    className="h-2 w-2 shrink-0 rounded-full"
                    style={{ background: s.color }}
                  />
                  <span className="truncate">{s.name}</span>
                </span>
              ))}
            </div>
            <div
              className="border-card-border flex gap-1 rounded-md border p-0.5 text-xs"
              role="group"
              aria-label="Range"
            >
              {RANGES.map((r) => (
                <button
                  key={r.label}
                  type="button"
                  onClick={() => setRange(r.label)}
                  aria-pressed={range === r.label}
                  className={cn(
                    "rounded px-2 py-0.5 transition-colors",
                    range === r.label
                      ? "bg-bg-raised text-text-1"
                      : "text-text-3 hover:text-text-2",
                  )}
                >
                  {r.label}
                </button>
              ))}
            </div>
          </div>
          {shown.some((s) => s.points.length > 1) ? (
            <RatingHistoryChart series={shown} height={180} />
          ) : (
            <p className="text-text-3 flex h-[180px] items-center justify-center text-sm">
              No games in this range
            </p>
          )}
        </div>
      </div>
    </Card>
  );
}
