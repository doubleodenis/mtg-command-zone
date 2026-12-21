import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { LeaderboardRow } from "@/components/features/leaderboard-list";
import type { LeaderboardEntry } from "@/types";

// What a pod leaderboard looks like. Shown as an example, so it's labeled.
// Made-up players, so no real person's name is on the public home page.
const EXAMPLE: { entry: LeaderboardEntry; delta: number }[] = [
  { entry: { id: "1", username: "phoenix", displayName: "Phoenix", avatarUrl: null, rating: 1064, matchesPlayed: 12, wins: 6, winRate: 50, rank: 1 }, delta: 28 },
  { entry: { id: "2", username: "nightfall", displayName: "Nightfall", avatarUrl: null, rating: 1021, matchesPlayed: 12, wins: 4, winRate: 33, rank: 2 }, delta: 8 },
  { entry: { id: "3", username: null, displayName: "Ember", avatarUrl: null, rating: 996, matchesPlayed: 4, wins: 1, winRate: 25, rank: 3 }, delta: -12 },
  { entry: { id: "4", username: "verdant", displayName: "Verdant", avatarUrl: null, rating: 973, matchesPlayed: 9, wins: 1, winRate: 11, rank: 4 }, delta: -24 },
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
          <h1 className="font-display text-4xl font-bold leading-[1.08] text-text-1 md:text-5xl">
            Keep score with your Commander pod.
          </h1>
          <p className="max-w-md text-lg text-text-2">
            Log who played, what they played and who won. CommandZone keeps a
            rating for every player in your pod, guests included.
          </p>
          <Button asChild size="lg">
            <Link href="/login?mode=signup">Make a pod</Link>
          </Button>
        </div>

        {/* Example leaderboard. Not interactive, so links are hidden from it. */}
        <div className="min-w-0 pointer-events-none select-none" aria-label="Example pod leaderboard">
          <Card className="overflow-hidden">
            <div className="flex items-center justify-between border-b border-card-border px-4 py-3">
              <span className="font-display font-bold text-text-1">Thursday pod</span>
              <span className="text-xs text-text-3">Example</span>
            </div>
            <div className="divide-y divide-card-border">
              {EXAMPLE.map(({ entry, delta }) => (
                <LeaderboardRow key={entry.id} entry={entry} delta={delta} rankBadge />
              ))}
            </div>
          </Card>
        </div>
      </section>

      <section className="space-y-3">
        <h2 className="text-label text-text-2">How it works</h2>
        <ol className="max-w-2xl space-y-2">
          {[
            ["Make a pod", "Share the invite link with the people you play with."],
            ["Log each game", "Who played, their commanders and who won. About five taps."],
            ["Guests count too", "Friends without an account play as guests and claim their games later."],
          ].map(([title, body], i) => (
            <li key={title} className="flex gap-3">
              <span className="w-4 shrink-0 font-data text-sm leading-6 text-accent">{i + 1}</span>
              <div>
                <p className="text-text-2">
                  <span className="font-semibold text-text-1">{title}.</span> {body}
                </p>
              </div>
            </li>
          ))}
        </ol>
      </section>
    </>
  );
}
