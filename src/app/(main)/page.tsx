import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Section } from "@/components/layout";
import { MatchPreviewCard } from "@/components/match/match-preview-card";
import { TopCommandersList } from "@/components/features/top-commanders-list";
import { PendingConfirmationCard } from "@/components/features/pending-confirmation-card";
import { PodStandingRow } from "@/components/features/collection-activity-card";
import { NavbarSearch } from "@/components/features/navbar-search";
import { LandingHero } from "@/components/features/landing-hero";
// Raw database queries
import { getActiveDecks } from "@/lib/supabase";
// Business logic / data transformations
import {
  getRecentMatchCards,
  getUserPendingConfirmations,
  getUserCollectionActivities,
  getTopCommanders,
} from "@/lib/services";

// Force dynamic rendering
export const dynamic = "force-dynamic";

export default async function HomePage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (user) {
    return <PersonalDashboard userId={user.id} />;
  }

  return <GlobalDashboard />;
}

// ============================================
// Global Dashboard (Logged Out)
// ============================================

async function GlobalDashboard() {
  const supabase = await createClient();

  // Fetch real data, with mock fallbacks
  const [recentMatchesResult, topCommandersResult] = await Promise.all([
    getRecentMatchCards(supabase, { limit: 5 }),
    getTopCommanders(supabase, { limit: 5 }),
  ]);

  // Use real data with empty state fallbacks
  const recentMatches = recentMatchesResult.success
    ? recentMatchesResult.data
    : [];

  const topCommanders = topCommandersResult.success
    ? topCommandersResult.data
    : [];

  return (
    <div className="space-y-10">
      <LandingHero />

      {/* Mobile search bar */}
      <div className="md:hidden">
        <NavbarSearch />
      </div>

      <Section title="Recent games">
        {recentMatches.length > 0 ? (
          <div className="space-y-3">
            {recentMatches.map((match) => (
              <MatchPreviewCard key={match.id} match={match} showPod />
            ))}
          </div>
        ) : (
          <Card>
            <CardContent className="p-6">
              <p className="text-text-2 text-center">No games logged yet.</p>
            </CardContent>
          </Card>
        )}
      </Section>

      <Section title="Top commanders">
        <Card>
          <CardContent className="p-0">
            {topCommanders.length > 0 ? (
              <TopCommandersList commanders={topCommanders} />
            ) : (
              <p className="text-text-2 py-8 text-center">
                No commanders played yet.
              </p>
            )}
          </CardContent>
        </Card>
      </Section>
    </div>
  );
}

// ============================================
// Personal Dashboard (Logged In)
// ============================================

async function PersonalDashboard({ userId }: { userId: string }) {
  const supabase = await createClient();

  const [
    recentMatchesResult,
    pendingResult,
    collectionsResult,
    userDecksResult,
  ] = await Promise.all([
    getRecentMatchCards(supabase, { limit: 5, userId }),
    getUserPendingConfirmations(supabase, userId),
    getUserCollectionActivities(supabase, userId, 10),
    getActiveDecks(supabase, userId),
  ]);

  const recentMatches = recentMatchesResult.success
    ? recentMatchesResult.data
    : [];
  const pendingConfirmations = pendingResult.success ? pendingResult.data : [];
  const userDecks = userDecksResult.success
    ? userDecksResult.data.map((d) => ({
        id: d.id,
        deckName: d.deckName,
        commanderName: d.commanderName,
      }))
    : [];

  // Pods you've played in first, best standing first
  const pods = (collectionsResult.success ? collectionsResult.data : []).sort(
    (a, b) =>
      Number(b.userStats.gamesPlayed > 0) -
        Number(a.userStats.gamesPlayed > 0) ||
      (a.userStats.rank ?? 99) - (b.userStats.rank ?? 99),
  );

  // Desktop: pods and anything waiting on you on the right, games on the left.
  // Phone: one column with Log game, then pods, then games. Desktop has Log
  // game in the navbar, so the sidebar doesn't repeat it.
  return (
    <div className="grid grid-cols-1 gap-8 lg:grid-cols-[minmax(0,1fr)_380px] lg:items-start">
      <h1 className="sr-only">Home</h1>
      <aside className="space-y-8 lg:sticky lg:top-6 lg:col-start-2 lg:row-start-1">
        <Button asChild className="w-full lg:hidden">
          <Link href="/matches/new">Log game</Link>
        </Button>

        {/* Mobile search bar */}
        <div className="md:hidden">
          <NavbarSearch />
        </div>

        {/* Your standing in each pod: the number the app exists for */}
        <Section
          title="Your pods"
          action={
            <Link
              href="/collections"
              className="text-accent hover:text-accent-fill text-sm transition-colors"
            >
              All pods
            </Link>
          }
        >
          {pods.length > 0 ? (
            <Card className="divide-card-border divide-y overflow-hidden">
              {pods.map((activity) => (
                <PodStandingRow
                  key={activity.collection.id}
                  activity={activity}
                  compact
                />
              ))}
            </Card>
          ) : (
            <Card>
              <CardContent className="p-6 text-center">
                <p className="text-text-2 mb-4">
                  You&apos;re not in a pod yet. Make one for the people you play
                  with, or ask a friend for their invite link.
                </p>
                <Button variant="secondary" asChild>
                  <Link href="/collections/new">Make a pod</Link>
                </Button>
              </CardContent>
            </Card>
          )}
        </Section>

        {/* Only when something is waiting on you */}
        {pendingConfirmations.length > 0 && (
          <Section title="Waiting for your confirmation">
            <div className="space-y-3">
              {pendingConfirmations.map((confirmation) => (
                <PendingConfirmationCard
                  key={confirmation.participantId}
                  confirmation={confirmation}
                  userDecks={userDecks}
                />
              ))}
            </div>
          </Section>
        )}
      </aside>

      <div className="lg:col-start-1 lg:row-start-1">
        <Section
          title="Recent games"
          action={
            <Link
              href="/matches"
              className="text-accent hover:text-accent-fill text-sm transition-colors"
            >
              All games
            </Link>
          }
        >
          {recentMatches.length > 0 ? (
            <div className="space-y-3">
              {recentMatches.map((match) => (
                <MatchPreviewCard
                  key={match.id}
                  match={match}
                  showElo
                  showPod
                />
              ))}
            </div>
          ) : (
            <Card>
              <CardContent className="p-6 text-center">
                <p className="text-text-2 mb-4">No games yet.</p>
                <Button variant="secondary" asChild>
                  <Link href="/matches/new">Log your first game</Link>
                </Button>
              </CardContent>
            </Card>
          )}
        </Section>
      </div>
    </div>
  );
}
