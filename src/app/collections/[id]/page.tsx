import { notFound } from "next/navigation";
import Link from "next/link";
import { Card, CardContent } from "@/components/ui/card";
import { Avatar, Badge } from "@/components/ui";
import { Section } from "@/components/layout";
import { MatchLog } from "@/components/match";
import { PendingMatchApprovals } from "@/components/collection";
import { LeaderboardList } from "@/components/features/leaderboard-list";
import { TopCommandersList } from "@/components/features/top-commanders-list";
import { createClient } from "@/lib/supabase/server";
import {
  getCollectionWithMembers,
  isCollectionMember,
  getPendingMatchApprovalsWithDetails,
  getPodLeaderboard,
} from "@/lib/supabase";
import { getRecentMatchCards, getTopCommanders } from "@/lib/services";
import type {
  CollectionMemberWithProfile,
  PendingMatchApproval,
} from "@/types";

// Force dynamic rendering
export const dynamic = "force-dynamic";

interface PageProps {
  params: Promise<{ id: string }>;
}

export default async function CollectionPage({ params }: PageProps) {
  const { id } = await params;
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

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
    (m) => m.userId === user?.id && m.role === "owner",
  );

  // If collection is private and user is not a member, return 404
  if (!collection.isPublic && !isMember) {
    notFound();
  }

  // Fetch additional data in parallel
  const [leaderboardResult, matchesResult, commandersResult] =
    await Promise.all([
      getPodLeaderboard(supabase, id),
      getRecentMatchCards(supabase, {
        limit: 8,
        collectionId: id,
        viewerUserId: user?.id,
      }),
      getTopCommanders(supabase, { limit: 5, collectionId: id }),
    ]);

  const leaderboard = leaderboardResult.success
    ? leaderboardResult.data
    : { combined: [], formats: [] };

  const recentMatches = matchesResult.success ? matchesResult.data : [];
  const topCommanders = commandersResult.success ? commandersResult.data : [];

  // Fetch pending approvals if owner and collection requires approval
  let pendingApprovals: PendingMatchApproval[] = [];
  const showPendingApprovals =
    isOwner && collection.matchAddPermission === "any_member_approval_required";

  if (showPendingApprovals) {
    const pendingResult = await getPendingMatchApprovalsWithDetails(
      supabase,
      id,
    );
    if (pendingResult.success) {
      pendingApprovals = pendingResult.data;
    }
  }

  // The viewer's username, to mark their leaderboard row
  let viewerUsername: string | null = null;
  if (user) {
    const { data: profile } = await supabase
      .from("profiles")
      .select("username")
      .eq("id", user.id)
      .maybeSingle();
    viewerUsername = profile?.username ?? null;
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

      {/* Leaderboard first: it's why people open the page */}
      <Section
        title="Leaderboard"
        action={
          <Link
            href={`/collections/${id}/leaderboard`}
            className="text-accent hover:text-accent-fill text-sm transition-colors"
          >
            Full leaderboard
          </Link>
        }
      >
        <Card>
          <CardContent className="p-0">
            <LeaderboardList
              entries={leaderboard.combined}
              formats={leaderboard.formats}
              viewerUsername={viewerUsername}
              limit={10}
            />
          </CardContent>
        </Card>
        {leaderboard.formats.length > 0 && (
          <p className="text-text-3 text-xs">
            Overall averages each player&apos;s format ratings, weighted by how
            many games they played.
          </p>
        )}
      </Section>

      {/* Desktop: games on the left, commanders and members beside them */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1fr)_380px] lg:items-start">
        {/* Recent games */}
        <Section
          title="Recent games"
          action={
            <Link
              href={`/collections/${id}/matches`}
              className="text-accent hover:text-accent-fill text-sm transition-colors"
            >
              All games
            </Link>
          }
        >
          <MatchLog
            matches={recentMatches.slice(0, 5)}
            groupByDate={false}
            showElo={!!user && isMember}
            emptyTitle="No games yet"
            emptyDescription="Games logged in this pod show up here."
          />
        </Section>

        <div className="space-y-6">
          {/* Top Commanders */}
          <Section title="Top commanders">
            <Card>
              <CardContent className="p-0">
                <TopCommandersList commanders={topCommanders} />
              </CardContent>
            </Card>
          </Section>

          {/* Members */}
          <Section
            title="Members"
            action={
              isOwner ? (
                <Link
                  href={`/collections/${id}/members`}
                  className="text-accent hover:text-accent-fill text-sm transition-colors"
                >
                  Manage
                </Link>
              ) : null
            }
          >
            <MembersList members={collection.members} />
          </Section>
        </div>
      </div>
    </>
  );
}

// ============================================
// Sub-components
// ============================================

function MembersList({ members }: { members: CollectionMemberWithProfile[] }) {
  return (
    <Card className="divide-card-border divide-y overflow-hidden">
      {members.map((member) => (
        <Link
          key={member.id}
          href={`/player/${member.profile.username}`}
          className="hover:bg-bg-raised/60 flex items-center gap-3 px-4 py-2.5 transition-colors"
        >
          <Avatar
            src={member.profile.avatarUrl}
            fallback={member.profile.displayName || member.profile.username}
            size="sm"
          />
          <span className="text-text-1 min-w-0 flex-1 truncate text-sm font-semibold">
            {member.profile.displayName || member.profile.username}
          </span>
          {member.role === "owner" && (
            <Badge variant="gold" className="text-xs">
              Owner
            </Badge>
          )}
        </Link>
      ))}
    </Card>
  );
}
