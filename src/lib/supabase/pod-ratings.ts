/**
 * Pod rating queries
 *
 * Ratings live in each pod. Every pod player (members and guests) has a
 * rating per format, and a combined rating: the games-weighted average of
 * their format ratings in that pod (view pod_player_ratings). The database
 * rebuilds them whenever a pod's matches change (migration 034), so the app
 * only reads them.
 */

import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/types/database.types";
import type { LeaderboardEntry } from "@/types/profile";
import type { PodStanding, RatingDelta, Result } from "@/types";
import { PERSONAL_POD_NAME } from "@/types/database-mappers";
import type { RatingHistoryRow } from "@/lib/rating-timeline";

type PlayerInfo = {
  id: string;
  display_name: string;
  user_id: string | null;
  profile: {
    username: string;
    display_name: string | null;
    avatar_url: string | null;
  } | null;
};

type FormatRatingRow = {
  pod_player_id: string;
  collection_id: string;
  format_id: string;
  rating: number;
  matches_played: number;
  wins: number;
  format: { slug: string; name: string } | null;
  pod_player: PlayerInfo | null;
};

const FORMAT_RATING_SELECT =
  "pod_player_id, collection_id, format_id, rating, matches_played, wins, " +
  "format:formats!pod_ratings_format_id_fkey(slug, name), " +
  "pod_player:pod_players!pod_ratings_pod_player_id_fkey(id, display_name, user_id, " +
  "profile:profiles!pod_players_user_id_fkey(username, display_name, avatar_url))";

function winRate(wins: number, games: number): number {
  return games > 0 ? Math.round((wins / games) * 100) : 0;
}

function rank(entries: LeaderboardEntry[]): LeaderboardEntry[] {
  return [...entries]
    .sort(
      (a, b) =>
        b.rating - a.rating ||
        b.matchesPlayed - a.matchesPlayed ||
        a.displayName.localeCompare(b.displayName),
    )
    .map((entry, index) => ({ ...entry, rank: index + 1 }));
}

function playerFields(player: PlayerInfo | null, fallbackName: string) {
  return {
    username: player?.profile?.username ?? null,
    displayName:
      player?.profile?.display_name ||
      player?.profile?.username ||
      player?.display_name ||
      fallbackName,
    avatarUrl: player?.profile?.avatar_url ?? null,
  };
}

export type PodLeaderboard = {
  /** Combined rating rows, ranked */
  combined: LeaderboardEntry[];
  /** One ranked list per format the pod has played */
  formats: Array<{ slug: string; name: string; entries: LeaderboardEntry[] }>;
};

/**
 * A pod's leaderboard: everyone who has played a rated game in the pod,
 * by combined rating, plus a ranking for each format.
 */
export async function getPodLeaderboard(
  client: SupabaseClient<Database>,
  collectionId: string,
): Promise<Result<PodLeaderboard>> {
  const [formatResult, combinedResult] = await Promise.all([
    client
      .from("pod_ratings")
      .select(FORMAT_RATING_SELECT)
      .eq("collection_id", collectionId)
      .gt("matches_played", 0),
    client
      .from("pod_player_ratings")
      .select("pod_player_id, display_name, rating, matches_played, wins")
      .eq("collection_id", collectionId),
  ]);

  if (formatResult.error) {
    return { success: false, error: formatResult.error.message };
  }
  if (combinedResult.error) {
    return { success: false, error: combinedResult.error.message };
  }

  const rows = formatResult.data as unknown as FormatRatingRow[];
  const players = new Map<string, PlayerInfo | null>();
  const byFormat = new Map<
    string,
    { slug: string; name: string; entries: LeaderboardEntry[] }
  >();

  for (const row of rows) {
    players.set(row.pod_player_id, row.pod_player);
    const slug = row.format?.slug ?? row.format_id;
    const name = row.format?.name ?? slug;
    if (!byFormat.has(slug)) byFormat.set(slug, { slug, name, entries: [] });
    byFormat.get(slug)!.entries.push({
      id: row.pod_player_id,
      ...playerFields(row.pod_player, "Player"),
      rating: row.rating,
      matchesPlayed: row.matches_played,
      wins: row.wins,
      winRate: winRate(row.wins, row.matches_played),
      rank: 0,
      formatSlug: slug,
      formatName: name,
    });
  }

  const combined: LeaderboardEntry[] = [];
  for (const row of combinedResult.data ?? []) {
    if (!row.pod_player_id || row.rating === null) continue;
    const games = row.matches_played ?? 0;
    const wins = row.wins ?? 0;
    combined.push({
      id: row.pod_player_id,
      ...playerFields(
        players.get(row.pod_player_id) ?? null,
        row.display_name ?? "Player",
      ),
      rating: row.rating,
      matchesPlayed: games,
      wins,
      winRate: winRate(wins, games),
      rank: 0,
    });
  }

  const formats = [...byFormat.values()]
    .map((f) => ({ ...f, entries: rank(f.entries) }))
    .sort(
      (a, b) =>
        b.entries.length - a.entries.length || a.name.localeCompare(b.name),
    );

  return { success: true, data: { combined: rank(combined), formats } };
}

/**
 * A registered player's standing in every pod the viewer can see:
 * combined rating and each format's rating, best pod first.
 */
export async function getPlayerPodStandings(
  client: SupabaseClient<Database>,
  userId: string,
): Promise<Result<PodStanding[]>> {
  const { data, error } = await client
    .from("pod_ratings")
    .select(
      "pod_player_id, collection_id, format_id, rating, matches_played, wins, " +
        "format:formats!pod_ratings_format_id_fkey(slug, name), " +
        "pod_player:pod_players!pod_ratings_pod_player_id_fkey!inner(user_id, " +
        "collection:collections!pod_players_collection_id_fkey(name, is_personal))",
    )
    .eq("pod_player.user_id", userId)
    .gt("matches_played", 0);

  if (error) {
    return { success: false, error: error.message };
  }

  type Row = Omit<FormatRatingRow, "pod_player"> & {
    pod_player: { user_id: string; collection: { name: string; is_personal: boolean } | null } | null;
  };

  const standings = new Map<string, PodStanding>();
  for (const row of data as unknown as Row[]) {
    let standing = standings.get(row.pod_player_id);
    if (!standing) {
      standing = {
        podPlayerId: row.pod_player_id,
        collectionId: row.collection_id,
        collectionName: row.pod_player?.collection?.is_personal
          ? PERSONAL_POD_NAME
          : (row.pod_player?.collection?.name ?? "Pod"),
        rating: 0,
        matchesPlayed: 0,
        wins: 0,
        formats: [],
      };
      standings.set(row.pod_player_id, standing);
    }
    standing.formats.push({
      podPlayerId: row.pod_player_id,
      collectionId: row.collection_id,
      formatId: row.format_id,
      formatName: row.format?.name ?? "",
      formatSlug: row.format?.slug ?? "",
      rating: row.rating,
      matchesPlayed: row.matches_played,
      wins: row.wins,
    });
  }

  // Combined rating: games-weighted average of the format ratings, rounded
  // the same way as the pod_player_ratings view.
  for (const standing of standings.values()) {
    const games = standing.formats.reduce((sum, f) => sum + f.matchesPlayed, 0);
    const weighted = standing.formats.reduce(
      (sum, f) => sum + f.rating * f.matchesPlayed,
      0,
    );
    standing.matchesPlayed = games;
    standing.wins = standing.formats.reduce((sum, f) => sum + f.wins, 0);
    standing.rating = games > 0 ? Math.round(weighted / games) : 0;
    standing.formats.sort((a, b) => b.matchesPlayed - a.matchesPlayed);
  }

  return {
    success: true,
    data: [...standings.values()].sort(
      (a, b) => b.matchesPlayed - a.matchesPlayed || b.rating - a.rating,
    ),
  };
}

/**
 * How a match moved each seat's pod rating, by pod player id. Seats that
 * weren't rated (a pending match, or a seat waiting for confirmation) are
 * missing from the map.
 */
export async function getMatchRatingChanges(
  client: SupabaseClient<Database>,
  matchId: string,
): Promise<Result<Map<string, RatingDelta>>> {
  const { data, error } = await client
    .from("pod_rating_history")
    .select("pod_player_id, rating_before, rating_after, delta")
    .eq("match_id", matchId);

  if (error) {
    return { success: false, error: error.message };
  }

  return {
    success: true,
    data: new Map(
      (data ?? []).map((row) => [
        row.pod_player_id,
        {
          before: row.rating_before,
          after: row.rating_after,
          delta: row.delta,
          isPositive: row.delta > 0,
        },
      ]),
    ),
  };
}

/**
 * Every rated game of a registered player, in pods the viewer can see: the
 * rows the home page's rating chart and recent form are built from (see
 * src/lib/rating-timeline.ts).
 */
export async function getPlayerRatingHistory(
  client: SupabaseClient<Database>,
  userId: string,
): Promise<Result<RatingHistoryRow[]>> {
  const { data, error } = await client
    .from("pod_rating_history")
    .select(
      "collection_id, format_id, match_id, rating_after, is_win, played_at, " +
        "pod_player:pod_players!pod_rating_history_pod_player_id_fkey!inner(user_id)",
    )
    .eq("pod_player.user_id", userId)
    .order("played_at", { ascending: true })
    .limit(2000);

  if (error) {
    return { success: false, error: error.message };
  }

  type Row = {
    collection_id: string;
    format_id: string;
    match_id: string;
    rating_after: number;
    is_win: boolean;
    played_at: string;
  };

  return {
    success: true,
    data: (data as unknown as Row[]).map((r) => ({
      collectionId: r.collection_id,
      formatId: r.format_id,
      matchId: r.match_id,
      ratingAfter: r.rating_after,
      isWin: r.is_win,
      playedAt: r.played_at,
    })),
  };
}
