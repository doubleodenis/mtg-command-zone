import { notFound } from "next/navigation";
import Link from "next/link";
import { Card, CardContent } from "@/components/ui/card";
import { Avatar, Badge } from "@/components/ui";
import { Section } from "@/components/layout";
import { MatchLog } from "@/components/match";
import { PendingMatchApprovals } from "@/components/collection";
import { LeaderboardList } from "@/components/features/leaderboard-list";
import { TopCommandersList } from "@/components/features/top-commanders-list";
import { DashboardStatCard } from "@/components/features/dashboard-stat-card";
import { createClient } from "@/lib/supabase/server";
import {
  getCollectionWithMembers,
  isCollectionMember,
  getPendingMatchApprovalsWithDetails,
  getPodLeaderboard,
} from "@/lib/supabase";
import {
  getRecentMatchCards,
  getTopCommanders,
  getUserStats,
  TOP_COMMANDER_EMPTY_LABEL,
} from "@/lib/services";
import type { CollectionMemberWithProfile, PendingMatchApproval } from "@/types";
import type { DeckWithStats } from "@/types/deck";

// Force dynamic rendering
export const dynamic = "force-dynamic";

interface PageProps {
  params: Promise<{ id: string }>;
}

export default async function CollectionPage({ params }: PageProps) {
  const { id } = await params;
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();

  // Fetch collection data
  const collectionResult = await getCollectionWithMembers(supabase, id);

  if (!collectionResult.success) {
    notFound();
  }

  const collection = collectionResult.data;

  // Check membership
  let isMember = false;
  if (user) {
    const memberResult = await isCollectionMember(supabase, id, user.id);
    isMember = memberResult.success && memberResult.data === true;
  }

  const isOwner = collection.members.some(
    (m) => m.userId === user?.id && m.role === "owner"
  );

  // If collection is private and user is not a member, return 404
  if (!collection.isPublic && !isMember) {
    notFound();
  }

  // Fetch additional data in parallel
  const [leaderboardResult, matchesResult, commandersResult] = await Promise.all([
    getPodLeaderboard(supabase, id),
    getRecentMatchCards(supabase, { limit: 8, collectionId: id, viewerUserId: user?.id }),
    getTopCommanders(supabase, { limit: 5, collectionId: id }),
  ]);

  const leaderboard = leaderboardResult.success
    ? leaderboardResult.data
    : { combined: [], formats: [] };

  const recentMatches = matchesResult.success ? matchesResult.data : [];
  const topCommanders = commandersResult.success ? commandersResult.data : [];

  // Fetch pending approvals if owner and collection requires approval
  let pendingApprovals: PendingMatchApproval[] = [];
  const showPendingApprovals = isOwner && collection.matchAddPermission === "any_member_approval_required";
  
  if (showPendingApprovals) {
    const pendingResult = await getPendingMatchApprovalsWithDetails(supabase, id);
    if (pendingResult.success) {
      pendingApprovals = pendingResult.data;
    }
  }

  // Highest win rate among commanders with enough games to rank
  const topCommander = topCommanders.find((c) => c.qualified) ?? null;
  
  // Highest win rate among players with at least 5 rated games in the pod
  const topWinRatePlayer =
    [...leaderboard.combined]
      .filter((p) => p.matchesPlayed >= 5)
      .sort((a, b) => b.winRate - a.winRate || b.matchesPlayed - a.matchesPlayed)[0] ?? null;

  // Get current user's stats for this collection
  let myWinRate = 0;
  let myBestDeck: DeckWithStats | null = null;

  if (user && isMember) {
    // Get user stats within collection
    const userStatsResult = await getUserStats(supabase, user.id, { collectionId: id });
    if (userStatsResult.success) {
      myWinRate = userStatsResult.data.winRate;
    }

    // Get user's best deck in collection by querying participations
    const { data: deckParticipations } = await supabase
      .from('match_participants')
      .select(`
        is_winner,
        deck:decks!match_participants_deck_id_fkey (
          id, deck_name, commander_name, partner_name, color_identity, bracket, is_active, created_at, owner_id
        )
      `)
      .eq('user_id', user.id)
      .in('match_id', recentMatches.map(m => m.id).length > 0 
        ? (await supabase.from('collection_matches').select('match_id').eq('collection_id', id)).data?.map(cm => cm.match_id) ?? []
        : []);

    if (deckParticipations && deckParticipations.length > 0) {
      // Aggregate stats by deck
      type DeckData = NonNullable<typeof deckParticipations[0]['deck']>;
      const deckStatsMap = new Map<string, { deck: DeckData, wins: number, games: number }>();
      for (const p of deckParticipations) {
        if (!p.deck) continue;
        const existing = deckStatsMap.get(p.deck.id);
        if (existing) {
          existing.games++;
          if (p.is_winner) existing.wins++;
        } else {
          deckStatsMap.set(p.deck.id, { deck: p.deck, wins: p.is_winner ? 1 : 0, games: 1 });
        }
      }

      // Find best deck (highest win rate with at least 2 games, or most games)
      const sortedDecks = Array.from(deckStatsMap.values())
        .map(d => ({
          ...d,
          winRate: d.games > 0 ? Math.round((d.wins / d.games) * 100) : 0
        }))
        .sort((a, b) => {
          // Prioritize decks with 2+ games, then by win rate
          if (a.games >= 2 && b.games < 2) return -1;
          if (b.games >= 2 && a.games < 2) return 1;
          return b.winRate - a.winRate;
        });

      if (sortedDecks.length > 0) {
        const best = sortedDecks[0];
        const deck = best.deck;
        myBestDeck = {
          id: deck.id,
          ownerId: deck.owner_id,
          commanderName: deck.commander_name,
          partnerName: deck.partner_name,
          deckName: deck.deck_name,
          colorIdentity: (deck.color_identity ?? []) as ('W' | 'U' | 'B' | 'R' | 'G')[],
          bracket: (deck.bracket ?? 1) as 1 | 2 | 3 | 4,
          isActive: deck.is_active,
          createdAt: deck.created_at ?? new Date().toISOString(),
          stats: {
            gamesPlayed: best.games,
            wins: best.wins,
            losses: best.games - best.wins,
            winRate: best.winRate,
          }
        };
      }
    }
  }

  return (
    <>
      {/* Pending Approvals (owner only) */}
      {showPendingApprovals && pendingApprovals.length > 0 && (
        <PendingMatchApprovals
          collectionId={id}
          initialPendingMatches={pendingApprovals}
        />
      )}

      {/* Quick Stats */}
      <Section title="COLLECTION STATS">
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          <DashboardStatCard
            label="Your Win Rate"
            animatedValue={myWinRate}
            suffix="%"
            sublabel={isMember ? undefined : "Join to track"}
          />
          <DashboardStatCard
            label="Your Best Deck"
            animatedValue={myBestDeck?.stats.winRate ?? 0}
            suffix="%"
            sublabel={myBestDeck?.commanderName ?? (isMember ? "No games yet" : "Join to track")}
          />
          <DashboardStatCard
            label="Top Player WR"
            animatedValue={topWinRatePlayer?.winRate ?? 0}
            suffix="%"
            sublabel={topWinRatePlayer?.displayName ?? topWinRatePlayer?.username ?? "No data"}
          />
          <DashboardStatCard
            label="Top Commander"
            animatedValue={topCommander?.stats?.winRate ?? 0}
            suffix="%"
            sublabel={topCommander ? topCommander.commanderName : TOP_COMMANDER_EMPTY_LABEL}
          />
        </div>
      </Section>

      {/* Leaderboard Preview */}
      <Section
        title="LEADERBOARD"
        action={
          <Link
            href={`/collections/${id}/leaderboard`}
            className="text-sm text-accent hover:text-accent-fill transition-colors"
          >
            View Full
          </Link>
        }
      >
        <Card>
          <CardContent className="p-0">
            <LeaderboardList
              entries={leaderboard.combined}
              formats={leaderboard.formats}
              limit={10}
            />
          </CardContent>
        </Card>
      </Section>

      {/* Recent Matches */}
      <Section
        title="RECENT MATCHES"
        action={
          <Link
            href={`/collections/${id}/matches`}
            className="text-sm text-accent hover:text-accent-fill transition-colors"
          >
            View All
          </Link>
        }
      >
        <MatchLog
          matches={recentMatches.slice(0, 5)}
          groupByDate
          showElo={!!user && isMember}
        />
      </Section>

      {/* Top Commanders */}
      <Section title="TOP COMMANDERS">
        <Card>
          <CardContent className="p-0">
            <TopCommandersList commanders={topCommanders} />
          </CardContent>
        </Card>
      </Section>

      {/* Members */}
      <Section
        title="MEMBERS"
        action={
          isOwner ? (
            <Link
              href={`/collections/${id}/members`}
              className="text-sm text-accent hover:text-accent-fill transition-colors"
            >
              Manage
            </Link>
          ) : null
        }
      >
        <MembersList members={collection.members} />
      </Section>
    </>
  );
}

// ============================================
// Sub-components
// ============================================

function MembersList({ members }: { members: CollectionMemberWithProfile[] }) {
  return (
    <Card>
      <CardContent className="p-4">
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-4">
          {members.map((member) => (
            <Link
              key={member.id}
              href={`/player/${member.profile.username}`}
              className="flex flex-col items-center gap-2 p-3 rounded-lg hover:bg-surface transition-colors"
            >
              <Avatar
                src={member.profile.avatarUrl}
                fallback={member.profile.username}
                size="lg"
              />
              <div className="text-center">
                <p className="text-sm font-medium text-text-1 truncate max-w-full">
                  {member.profile.username}
                </p>
                {member.role === "owner" && (
                  <Badge variant="gold" className="mt-1 text-xs">
                    Owner
                  </Badge>
                )}
              </div>
            </Link>
          ))}
        </div>
      </CardContent>
    </Card>
  );
}
