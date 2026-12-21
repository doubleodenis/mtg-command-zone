import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { TiltCard } from "@/components/features/tilt-card";
import {
  LeaderboardColumnHeads,
  LeaderboardRow,
} from "@/components/features/leaderboard-list";
import type { LeaderboardEntry } from "@/types";

// What a pod leaderboard looks like. Shown as an example, so it's labeled.
// Made-up players, so no real person's name is on the public home page.
const EXAMPLE: { entry: LeaderboardEntry; delta: number }[] = [
  {
    entry: {
      id: "1",
      username: "phoenix",
      displayName: "Phoenix",
      avatarUrl: null,
      rating: 1064,
      matchesPlayed: 12,
      wins: 6,
      winRate: 50,
      rank: 1,
    },
    delta: 28,
  },
  {
    entry: {
      id: "2",
      username: "nightfall",
      displayName: "Nightfall",
      avatarUrl: null,
      rating: 1021,
      matchesPlayed: 12,
      wins: 4,
      winRate: 33,
      rank: 2,
    },
    delta: 8,
  },
  {
    entry: {
      id: "3",
      username: null,
      displayName: "Ember",
      avatarUrl: null,
      rating: 996,
      matchesPlayed: 4,
      wins: 1,
      winRate: 25,
      rank: 3,
    },
    delta: -12,
  },
  {
    entry: {
      id: "4",
      username: "verdant",
      displayName: "Verdant",
      avatarUrl: null,
      rating: 973,
      matchesPlayed: 9,
      wins: 1,
      winRate: 11,
      rank: 4,
    },
    delta: -24,
  },
];

/**
 * Signed-out hero: what the app does, one action, and an example pod
 * leaderboard. Then three steps for how it works.
 */
export function LandingHero() {
  return (
    <>
      <section className="grid grid-cols-1 items-center gap-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)] lg:gap-12">
        <div className="space-y-5">
          <h1 className="font-display text-text-1 text-4xl leading-[1.08] font-bold md:text-5xl">
            Keep score with your Commander pod.
          </h1>
          <p className="text-text-2 max-w-md text-lg">
            Log who played, what they played and who won. CommandZone keeps a
            rating for every player in your pod, guests included.
          </p>
          <Button asChild size="lg">
            <Link href="/login?mode=signup">Make a pod</Link>
          </Button>
        </div>

        {/* Example leaderboard. Not interactive, so links are hidden from it. */}
        <div
          className="mx-auto w-full max-w-md min-w-0 select-none lg:mr-0"
          aria-label="Example pod leaderboard"
        >
          <TiltCard>
            <Card className="pointer-events-none overflow-hidden">
              <div className="border-card-border flex items-center justify-between border-b px-4 py-3">
                <span className="font-display text-text-1 font-bold">
                  Thursday pod
                </span>
                <span className="text-text-3 text-xs">Example</span>
              </div>
              <LeaderboardColumnHeads withDelta />
              <div className="divide-card-border border-card-border divide-y border-t">
                {EXAMPLE.map(({ entry, delta }) => (
                  <LeaderboardRow
                    key={entry.id}
                    entry={entry}
                    delta={delta}
                    rankBadge
                    hideLabels
                  />
                ))}
              </div>
            </Card>
          </TiltCard>
        </div>
      </section>

      <section className="space-y-3">
        <h2 className="text-label text-text-2">How it works</h2>
        <ol className="max-w-2xl space-y-2">
          {[
            [
              "Make a pod",
              "Share the invite link with the people you play with.",
            ],
            [
              "Log each game",
              "Who played, their commanders and who won. About five taps.",
            ],
            [
              "Guests count too",
              "Friends without an account play as guests and claim their games later.",
            ],
          ].map(([title, body], i) => (
            <li key={title} className="flex gap-3">
              <span className="font-data text-accent w-4 shrink-0 text-sm leading-6">
                {i + 1}
              </span>
              <div>
                <p className="text-text-2">
                  <span className="text-text-1 font-semibold">{title}.</span>{" "}
                  {body}
                </p>
              </div>
            </li>
          ))}
        </ol>
      </section>
    </>
  );
}
