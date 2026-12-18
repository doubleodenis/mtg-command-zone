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
import type { ColorIdentity, PodStanding, RatingDelta, Result } from "@/types";
import { getColorIdentitiesByName } from "@/lib/scryfall/api";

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

type SeatRow = {
  pod_player_id: string | null;
  guest_commander_name: string | null;
  deck: { commander_name: string; color_identity: string[] } | null;
};

/**
 * Each pod player's most played commander in the pod, with its colors.
 * Registered players' colors come from their deck; guests' commanders are
 * stored by name, so their colors are looked up on Scryfall.
 */
async function getPodCommanders(
  client: SupabaseClient<Database>,
  collectionId: string,
): Promise<Map<string, { name: string; colors: ColorIdentity }>> {
  const { data } = await client
    .from("match_participants")
    .select(
      "pod_player_id, guest_commander_name, " +
        "deck:decks!match_participants_deck_id_fkey(commander_name, color_identity), " +
        "match:matches!match_participants_match_id_fkey!inner(pod_id)",
    )
    .eq("match.pod_id", collectionId)
    .not("pod_player_id", "is", null);

  const counts = new Map<string, Map<string, { n: number; colors: ColorIdentity | null }>>();
  for (const seat of (data ?? []) as unknown as SeatRow[]) {
    const name = seat.deck?.commander_name ?? seat.guest_commander_name;
    if (!seat.pod_player_id || !name) continue;
    const perPlayer = counts.get(seat.pod_player_id) ?? new Map();
    const entry = perPlayer.get(name) ?? {
      n: 0,
      colors: seat.deck ? (seat.deck.color_identity as ColorIdentity) : null,
    };
    entry.n += 1;
    perPlayer.set(name, entry);
    counts.set(seat.pod_player_id, perPlayer);
  }

  const top = new Map<string, { name: string; colors: ColorIdentity | null }>();
  for (const [playerId, perPlayer] of counts) {
    const [name, entry] = [...perPlayer.entries()].sort((a, b) => b[1].n - a[1].n)[0];
    top.set(playerId, { name, colors: entry.colors });
  }

  const missing = [...top.values()].filter((t) => t.colors === null).map((t) => t.name);
  const looked = missing.length > 0 ? await getColorIdentitiesByName(missing) : new Map();

  const result = new Map<string, { name: string; colors: ColorIdentity }>();
  for (const [playerId, t] of top) {
    result.set(playerId, { name: t.name, colors: t.colors ?? looked.get(t.name) ?? [] });
  }
  return result;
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
  const [formatResult, combinedResult, commanders] = await Promise.all([
    client
      .from("pod_ratings")
      .select(FORMAT_RATING_SELECT)
      .eq("collection_id", collectionId)
      .gt("matches_played", 0),
    client
      .from("pod_player_ratings")
      .select("pod_player_id, display_name, rating, matches_played, wins")
      .eq("collection_id", collectionId),
    getPodCommanders(client, collectionId),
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
      topCommander: commanders.get(row.pod_player_id)?.name ?? null,
      colors: commanders.get(row.pod_player_id)?.colors ?? [],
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
      topCommander: commanders.get(row.pod_player_id)?.name ?? null,
      colors: commanders.get(row.pod_player_id)?.colors ?? [],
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
        "collection:collections!pod_players_collection_id_fkey(name))",
    )
    .eq("pod_player.user_id", userId)
    .gt("matches_played", 0);

  if (error) {
    return { success: false, error: error.message };
  }

  type Row = Omit<FormatRatingRow, "pod_player"> & {
    pod_player: { user_id: string; collection: { name: string } | null } | null;
  };

  const standings = new Map<string, PodStanding>();
  for (const row of data as unknown as Row[]) {
    let standing = standings.get(row.pod_player_id);
    if (!standing) {
      standing = {
        podPlayerId: row.pod_player_id,
        collectionId: row.collection_id,
        collectionName: row.pod_player?.collection?.name ?? "Pod",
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
