import { redirect } from "next/navigation";
import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { getRecentMatchCards } from "@/lib/services";
import { PageHeader } from "@/components/layout";
import { Button } from "@/components/ui/button";
import { MatchLog } from "@/components/match";

export default async function MatchesPage() {
  const supabase = await createClient();

  // Check auth
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/login");
  }

  // Fetch user's matches
  const matchesResult = await getRecentMatchCards(supabase, {
    userId: user.id,
    limit: 100,
  });

  const matches = matchesResult.success ? matchesResult.data : [];

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <PageHeader
          title="Your games"
                  />
        <Button asChild>
          <Link href="/matches/new">Log game</Link>
        </Button>
      </div>
      
      <MatchLog
        wide
        matches={matches}
        showElo
        showFilters
        currentUserId={user.id}
        title="All games"
        emptyTitle="No games yet"
        emptyDescription="Log your first game to start your record."
        emptyAction={
          <Button asChild>
            <Link href="/matches/new">Log game</Link>
          </Button>
        }
      />
    </div>
  );
}
