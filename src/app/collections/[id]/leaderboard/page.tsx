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

  const { data: { user } } = await supabase.auth.getUser();
  const [leaderboardResult, profileResult] = await Promise.all([
    getPodLeaderboard(supabase, id),
    user
      ? supabase.from("profiles").select("username").eq("id", user.id).maybeSingle()
      : Promise.resolve({ data: null }),
  ]);
  const leaderboard = leaderboardResult.success
    ? leaderboardResult.data
    : { combined: [], formats: [] };

  return (
    <>
      <Card>
        <CardContent className="p-0">
          <LeaderboardList
            entries={leaderboard.combined}
            formats={leaderboard.formats}
            viewerUsername={profileResult.data?.username ?? null}
          />
        </CardContent>
      </Card>
      <p className="mt-3 text-xs text-text-3">
        Overall averages each player&apos;s format ratings in this pod, weighted by how many games they played.
      </p>
    </>
  );
}
