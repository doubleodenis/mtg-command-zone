import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { Card, CardContent } from "@/components/ui/card";
import { Avatar, ColorIdentity } from "@/components/ui";
import { Section } from "@/components/layout";
import { DashboardStatCard } from "@/components/features/dashboard-stat-card";
import { ColorRadarChart } from "@/components/features/color-radar-chart";
import { PlayerComparisonCard } from "@/components/features/player-comparison-card";
import { MatchPreviewCard } from "@/components/match/match-preview-card";
import { TopCommandersList } from "@/components/features/top-commanders-list";
import { createClient } from "@/lib/supabase/server";
import {
  getCurrentUsername,
  getProfileByUsername,
  getUserStats,
  getUserStreaks,
  getFormatStats,
  getUserDecksWithStats,
  getPlayerPodStandings,
} from "@/lib/supabase";
import {
  getRecentMatchCards,
  getHeadToHeadComparison,
} from "@/lib/services";
import type { PodStanding } from "@/types";
import { countDeckColors, type DeckColor, type DeckColorCounts } from "@/lib/deck-colors";
import { formatShort } from "@/lib/format-label";

// Type for formatted format stats in the UI
type FormatStatEntry = {
  formatSlug: string;
  formatName: string;
  matchesPlayed: number;
  winRate: number;
};

// Force dynamic rendering
export const dynamic = "force-dynamic";

interface PageProps {
  params: Promise<{ username: string }>;
}

export default async function PlayerProfilePage({ params }: PageProps) {
  const { username } = await params;
  const supabase = await createClient();

  // Get the current logged-in user
  const { data: { user: currentUser } } = await supabase.auth.getUser();

  // Get the profile being viewed
  const profileResult = await getProfileByUsername(supabase, username);
  
  if (!profileResult.success) {
    const current = await getCurrentUsername(supabase, username);
    if (current) redirect(`/player/${current}`);
    notFound();
  }
  
  const profile = profileResult.data;
  const isOwnProfile = currentUser?.id === profile.id;

  // Fetch all user data in parallel
  const [statsResult, standingsResult, formatStatsResult, recentMatchesResult, userDecksResult, streaksResult] = await Promise.all([
    getUserStats(supabase, profile.id),
    getPlayerPodStandings(supabase, profile.id),
    getFormatStats(supabase, profile.id),
    getRecentMatchCards(supabase, { userId: profile.id, viewerUserId: currentUser?.id, limit: 5 }),
    getUserDecksWithStats(supabase, profile.id),
    getUserStreaks(supabase, profile.id),
  ]);

  // Extract data with fallbacks
  const stats = statsResult.success ? statsResult.data : {
    totalMatches: 0,
    wins: 0,
    losses: 0,
    winRate: 0,
    currentStreak: 0,
    longestWinStreak: 0,
  };
  
  const streaks = streaksResult.success ? streaksResult.data : { current: 0, longestWin: 0 };

  // Pod ratings the viewer can see (pods they share with this player)
  const podStandings = standingsResult.success
    ? [...standingsResult.data].sort((a, b) => b.matchesPlayed - a.matchesPlayed)
    : [];
  const formatStats = formatStatsResult.success ? formatStatsResult.data : [];
  const recentMatches = recentMatchesResult.success ? recentMatchesResult.data : [];
  
  // Sort decks by games played to get top commanders
  const userDecks = userDecksResult.success ? userDecksResult.data : [];
  const topCommanders = [...userDecks]
    .sort((a, b) => b.stats.gamesPlayed - a.stats.gamesPlayed)
    .slice(0, 5);

  // Best commander: highest win rate among decks with 3+ games, else the most played
  const bestCommander =
    [...userDecks]
      .filter((d) => d.stats.gamesPlayed >= 3)
      .sort((a, b) => b.stats.winRate - a.stats.winRate || b.stats.gamesPlayed - a.stats.gamesPlayed)[0] ??
    topCommanders[0] ??
    null;

  // Get real head-to-head comparison only when viewing another user's profile
  let comparisonData = null;
  if (!isOwnProfile && currentUser) {
    const comparisonResult = await getHeadToHeadComparison(supabase, currentUser.id, profile.id);
    if (comparisonResult.success) {
      // Only show comparison if there are shared matches
      const data = comparisonResult.data;
      const hasSharedMatches = data.asEnemies.matchesPlayed > 0 || data.asTeammates.matchesPlayed > 0;
      comparisonData = hasSharedMatches ? data : null;
    }
  }

  // The colors of the decks they have now, played or not
  const activeDecks = userDecks.filter((d) => d.isActive);
  const deckColors = countDeckColors(activeDecks);

  // Transform format stats to expected format
  const formattedFormatStats = formatStats.map((s) => ({
    formatSlug: s.formatName.toLowerCase().replace(/ /g, '-'),
    formatName: s.formatName,
    matchesPlayed: s.totalMatches,
    winRate: s.winRate,
  }));

  return (
    <div className="space-y-8">
      {/* Profile Header */}
      <ProfileHeader profile={profile} />

      {/* Head-to-Head Comparison (only when viewing someone else's profile) */}
      {comparisonData && (
        <Section title="Compared to you">
          <PlayerComparisonCard data={comparisonData} />
        </Section>
      )}

      {/* Stats Grid */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <DashboardStatCard
          label="Win rate"
          animatedValue={stats.winRate}
          suffix="%"
          sublabel={`${stats.wins}W - ${stats.losses}L`}
        />
        <DashboardStatCard
          label="Games"
          animatedValue={stats.totalMatches}
        />
        <DashboardStatCard
          label="Best commander"
          animatedValue={bestCommander?.stats.winRate ?? 0}
          suffix="%"
          sublabel={bestCommander?.commanderName ?? "No decks yet"}
        />
        <DashboardStatCard
          label="Streak"
          animatedValue={Math.abs(streaks.current)}
          prefix={streaks.current > 0 ? "W" : streaks.current < 0 ? "L" : ""}
          tone={streaks.current > 0 ? "win" : streaks.current < 0 ? "loss" : undefined}
          sublabel={streaks.longestWin > 0 ? `Best W${streaks.longestWin}` : undefined}
        />
      </div>

      {/* Main Content - Two Column Layout */}
      <div className="grid grid-cols-1 gap-8 lg:grid-cols-3">
        {/* Left Column - Charts & Stats */}
        <div className="lg:col-span-2 space-y-8">
          {/* Ratings in each pod */}
          <Section title="Pod ratings">
            <Card>
              <CardContent className="p-0">
                <PodStandingsList standings={podStandings} />
              </CardContent>
            </Card>
          </Section>

          {/* Recent Matches */}
          <Section
            title="Recent games"
            action={
              <Link
                href={`/player/${username}/matches`}
                className="text-sm text-accent hover:text-accent-fill transition-colors"
              >
                View All
              </Link>
            }
          >
            <div className="space-y-4">
              {recentMatches.length > 0 ? (
                recentMatches.map((match) => (
                  <MatchPreviewCard 
                    key={match.id} 
                    match={match} 
                    showElo={isOwnProfile}
                  />
                ))
              ) : (
                <p className="text-text-3 text-center py-8">No games yet</p>
              )}
            </div>
          </Section>
        </div>

        {/* Right Column - Color Identity & Format Stats */}
        <div className="space-y-8">
          {/* Color Identity Radar */}
          <Section
            title="Color profile"
            action={
              activeDecks.length > 0 && (
                <span className="text-sm tabular-nums text-text-3">
                  {activeDecks.length} {activeDecks.length === 1 ? "deck" : "decks"}
                </span>
              )
            }
          >
            <Card>
              <CardContent className="p-4">
                <ColorRadarChart colors={deckColors} deckCount={activeDecks.length} height={220} />
                <ColorBreakdown colors={deckColors} deckCount={activeDecks.length} />
              </CardContent>
            </Card>
          </Section>

          {/* Format Performance */}
          <Section title="Format stats">
            <Card>
              <CardContent className="p-0">
                <FormatStatsList formatStats={formattedFormatStats} />
              </CardContent>
            </Card>
          </Section>

          {/* Top Commanders */}
          <Section title="Top commanders">
            <Card>
              <CardContent className="p-0">
                <TopCommandersList commanders={topCommanders} />
              </CardContent>
            </Card>
          </Section>
        </div>
      </div>
    </div>
  );
}

// ============================================
// Sub-components
// ============================================

function ProfileHeader({
  profile,
}: {
  profile: { username: string; displayName: string | null; avatarUrl: string | null };
}) {
  return (
    <div className="flex flex-col sm:flex-row items-center gap-6">
      {/* Avatar */}
      <Avatar
        src={profile.avatarUrl}
        fallback={profile.displayName || profile.username}
        size="xl"
        className="ring-4 ring-accent/30"
      />

      {/* Info */}
      <div className="flex-1 text-center sm:text-left">
        <h1 className="font-display text-3xl font-bold text-text-1 mb-1 wrap-anywhere">
          {profile.displayName || profile.username}
        </h1>
        <p className="text-sm text-text-2">@{profile.username}</p>
      </div>
    </div>
  );
}

const COLOR_ORDER: DeckColor[] = ["W", "U", "B", "R", "G"];

/** The share of decks that run each color, most common first */
function ColorBreakdown({
  colors,
  deckCount,
}: {
  colors: DeckColorCounts;
  deckCount: number;
}) {
  if (deckCount === 0) {
    return (
      <div className="mt-4 pt-4 border-t border-card-border">
        <p className="text-text-3 text-sm text-center py-2">No decks yet</p>
      </div>
    );
  }

  const rows = COLOR_ORDER.map((color) => ({
    color,
    percent: Math.round((colors[color] / deckCount) * 100),
  })).sort((a, b) => b.percent - a.percent);

  return (
    <div className="mt-4 pt-4 border-t border-card-border space-y-2">
      {rows.map(({ color, percent }) => (
        <div key={color} className="flex items-center gap-3">
          <ColorIdentity colors={[color]} size="md" />
          <div className="flex-1">
            <div className="h-2 bg-surface rounded-full overflow-hidden">
              <div
                className="h-full bg-accent/60 rounded-full"
                style={{ width: `${percent}%` }}
              />
            </div>
          </div>
          <span className="text-sm text-text-2 w-16 text-right tabular-nums">
            {percent}%
          </span>
        </div>
      ))}
    </div>
  );
}

function FormatStatsList({
  formatStats,
}: {
  formatStats: FormatStatEntry[];
}) {
  return (
    <div className="divide-y divide-card-border">
      {formatStats.map((format) => (
        <div
          key={format.formatSlug}
          className="flex items-center justify-between px-4 py-3"
        >
          <div>
            <p className="font-medium text-text-1">{format.formatName}</p>
            <p className="text-xs text-text-3">
              {format.matchesPlayed} {format.matchesPlayed === 1 ? 'game' : 'games'}
            </p>
          </div>
          <div className="text-right">
            <p className="font-display font-bold text-text-1">{format.winRate}%</p>
            <p className="text-xs text-text-3">WR</p>
          </div>
        </div>
      ))}
    </div>
  );
}

function PodStandingsList({ standings }: { standings: PodStanding[] }) {
  if (standings.length === 0) {
    return <p className="text-text-3 text-sm text-center py-8">No rated pod games yet</p>;
  }

  return (
    <div className="divide-y divide-card-border">
      {standings.map((standing) => (
        <Link
          key={standing.podPlayerId}
          href={`/collections/${standing.collectionId}/leaderboard`}
          className="flex items-center gap-3 px-4 py-3 transition-colors hover:bg-bg-raised/60"
        >
          <div className="min-w-0 flex-1">
            <p className="truncate font-bold text-text-1">{standing.collectionName}</p>
            <div className="mt-1 flex flex-wrap gap-1">
              {standing.formats.map((f) => (
                <span
                  key={f.formatSlug}
                  className="inline-flex items-baseline gap-1.5 rounded-[5px] border border-card-border bg-card-raised px-1.5 py-0.5 text-xs leading-4"
                >
                  <span className="font-medium text-text-2">{formatShort(f.formatSlug, f.formatName)}</span>
                  <span className="font-display font-semibold tabular-nums text-text-1">{f.rating.toLocaleString()}</span>
                </span>
              ))}
            </div>
          </div>
          <div className="hidden w-16 shrink-0 text-right sm:block">
            <p className="font-display text-base font-semibold tabular-nums text-text-1">{standing.matchesPlayed}</p>
            <p className="text-xs text-text-3">{standing.matchesPlayed === 1 ? 'game' : 'games'}</p>
          </div>
          <div className="w-14 shrink-0 text-right sm:w-16">
            <p className="font-display text-base font-semibold tabular-nums text-text-1">
              {standing.matchesPlayed > 0 ? Math.round((standing.wins / standing.matchesPlayed) * 100) : 0}%
            </p>
            <p className="text-xs text-text-3">WR</p>
          </div>
          <div className="w-20 shrink-0 text-right sm:w-24">
            <p className="font-display text-lg font-bold tabular-nums text-text-1 sm:text-2xl">
              {standing.rating.toLocaleString()}
            </p>
            <p className="text-xs text-text-3">rating</p>
          </div>
        </Link>
      ))}
    </div>
  );
}
