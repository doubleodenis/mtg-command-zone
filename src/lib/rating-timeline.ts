/**
 * A player's combined pod rating over time, built from their
 * pod_rating_history rows. Pure, so it is unit-tested.
 *
 * The combined pod rating is the games-weighted average of the player's
 * format ratings in that pod (the pod_player_ratings view). Replaying the
 * rows in order gives that number after each game.
 */

export type RatingHistoryRow = {
  collectionId: string;
  formatId: string;
  matchId: string;
  ratingAfter: number;
  isWin: boolean;
  playedAt: string;
};

export type PodTimeline = {
  collectionId: string;
  /** Combined pod rating after each game, oldest first */
  points: { playedAt: string; rating: number }[];
};

export type GameResult = "W" | "L";

function byTime(a: RatingHistoryRow, b: RatingHistoryRow): number {
  return (
    a.playedAt.localeCompare(b.playedAt) || a.matchId.localeCompare(b.matchId)
  );
}

/** One timeline per pod, each point the combined rating after a game */
export function buildPodTimelines(rows: RatingHistoryRow[]): PodTimeline[] {
  const pods = new Map<
    string,
    {
      formats: Map<string, { rating: number; games: number }>;
      points: PodTimeline["points"];
    }
  >();

  for (const row of [...rows].sort(byTime)) {
    let pod = pods.get(row.collectionId);
    if (!pod) {
      pod = { formats: new Map(), points: [] };
      pods.set(row.collectionId, pod);
    }
    const format = pod.formats.get(row.formatId) ?? { rating: 0, games: 0 };
    format.rating = row.ratingAfter;
    format.games += 1;
    pod.formats.set(row.formatId, format);

    let weighted = 0;
    let games = 0;
    for (const f of pod.formats.values()) {
      weighted += f.rating * f.games;
      games += f.games;
    }
    pod.points.push({
      playedAt: row.playedAt,
      rating: Math.round(weighted / games),
    });
  }

  return [...pods.entries()].map(([collectionId, pod]) => ({
    collectionId,
    points: pod.points,
  }));
}

/** The player's latest results across all pods, newest first */
export function recentResults(
  rows: RatingHistoryRow[],
  count = 10,
): GameResult[] {
  return [...rows]
    .sort((a, b) => byTime(b, a))
    .slice(0, count)
    .map((r) => (r.isWin ? "W" : "L"));
}

/**
 * Rating change over the points since `sinceIso`: the last rating minus the
 * rating just before the window (or the first rating in it, when the player
 * had none before). Null when there were no games in the window.
 */
export function changeSince(
  points: PodTimeline["points"],
  sinceIso: string | null,
): number | null {
  if (points.length === 0) return null;
  if (sinceIso === null)
    return points[points.length - 1].rating - points[0].rating;
  const firstIn = points.findIndex((p) => p.playedAt >= sinceIso);
  if (firstIn === -1) return null;
  const before =
    firstIn > 0 ? points[firstIn - 1].rating : points[firstIn].rating;
  return points[points.length - 1].rating - before;
}

/**
 * The points to draw for one pod over a range ending now. A pod with games
 * before the range starts at the rating it had then, and every line runs
 * flat from its last game to now, so a pod you haven't played lately still
 * shows where you stand. Empty when the pod has no games up to now.
 */
export function windowPoints(
  points: PodTimeline["points"],
  sinceIso: string | null,
  nowIso: string,
): PodTimeline["points"] {
  const inWindow = sinceIso
    ? points.filter((p) => p.playedAt >= sinceIso)
    : [...points];
  const before = sinceIso
    ? points.filter((p) => p.playedAt < sinceIso).at(-1)
    : undefined;

  const out =
    before && sinceIso
      ? [{ playedAt: sinceIso, rating: before.rating }, ...inWindow]
      : inWindow;
  const last = out.at(-1);
  if (last && last.playedAt < nowIso)
    out.push({ playedAt: nowIso, rating: last.rating });
  return out;
}
