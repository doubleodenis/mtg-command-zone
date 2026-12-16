import { Card, CardContent } from "@/components/ui/card";
import { LeaderboardList } from "@/components/features/leaderboard-list";
import { createClient } from "@/lib/supabase/server";
import { getPodLeaderboard } from "@/lib/supabase";

// Force dynamic rendering
export const dynamic = "force-dynamic";

interface PageProps {
  params: Promise<{ id: string }>;
}

export default async function CollectionLeaderboardPage({ params }: PageProps) {
  const { id } = await params;
  const supabase = await createClient();

  const leaderboardResult = await getPodLeaderboard(supabase, id);
  const leaderboard = leaderboardResult.success
    ? leaderboardResult.data
    : { combined: [], formats: [] };

  return (
    <>
      <Card>
        <CardContent className="p-0">
          <LeaderboardList entries={leaderboard.combined} formats={leaderboard.formats} />
        </CardContent>
      </Card>
      <p className="mt-3 text-xs text-text-3">
        Combined is each player&apos;s format ratings in this pod, averaged by games played.
      </p>
    </>
  );
}
