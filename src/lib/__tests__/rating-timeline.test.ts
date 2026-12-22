import { describe, expect, it } from "vitest";
import {
  buildPodTimelines,
  changeSince,
  recentResults,
  windowPoints,
  type RatingHistoryRow,
} from "@/lib/rating-timeline";

const row = (over: Partial<RatingHistoryRow>): RatingHistoryRow => ({
  collectionId: "pod",
  formatId: "ffa",
  matchId: "m",
  ratingAfter: 1000,
  isWin: false,
  playedAt: "2026-12-01T00:00:00Z",
  ...over,
});

describe("buildPodTimelines", () => {
  it("averages format ratings weighted by games, after each game", () => {
    const [pod] = buildPodTimelines([
      row({
        matchId: "1",
        formatId: "ffa",
        ratingAfter: 1020,
        playedAt: "2026-12-01T00:00:00Z",
      }),
      row({
        matchId: "2",
        formatId: "ffa",
        ratingAfter: 1040,
        playedAt: "2026-12-02T00:00:00Z",
      }),
      row({
        matchId: "3",
        formatId: "1v1",
        ratingAfter: 970,
        playedAt: "2026-12-03T00:00:00Z",
      }),
    ]);
    // After game 3: ffa 1040 over 2 games, 1v1 970 over 1 game
    expect(pod.points.map((p) => p.rating)).toEqual([
      1020,
      1040,
      Math.round((1040 * 2 + 970) / 3),
    ]);
  });

  it("keeps pods apart and orders by time, not input order", () => {
    const timelines = buildPodTimelines([
      row({
        collectionId: "b",
        matchId: "2",
        ratingAfter: 990,
        playedAt: "2026-12-02T00:00:00Z",
      }),
      row({
        collectionId: "a",
        matchId: "3",
        ratingAfter: 1030,
        playedAt: "2026-12-03T00:00:00Z",
      }),
      row({
        collectionId: "a",
        matchId: "1",
        ratingAfter: 1010,
        playedAt: "2026-12-01T00:00:00Z",
      }),
    ]);
    const a = timelines.find((t) => t.collectionId === "a");
    expect(a?.points.map((p) => p.rating)).toEqual([1010, 1030]);
    expect(timelines).toHaveLength(2);
  });
});

describe("recentResults", () => {
  it("lists the newest results first, across pods", () => {
    const results = recentResults(
      [
        row({ matchId: "1", isWin: true, playedAt: "2026-12-01T00:00:00Z" }),
        row({
          matchId: "2",
          isWin: false,
          playedAt: "2026-12-03T00:00:00Z",
          collectionId: "other",
        }),
        row({ matchId: "3", isWin: true, playedAt: "2026-12-02T00:00:00Z" }),
      ],
      2,
    );
    expect(results).toEqual(["L", "W"]);
  });
});

describe("changeSince", () => {
  const points = [
    { playedAt: "2026-10-01", rating: 1000 },
    { playedAt: "2026-11-15", rating: 1030 },
    { playedAt: "2026-12-10", rating: 1050 },
  ];

  it("measures from the rating just before the window", () => {
    expect(changeSince(points, "2026-11-01")).toBe(50);
    expect(changeSince(points, "2026-11-20")).toBe(20);
  });

  it("measures from the first rating when everything is in the window", () => {
    expect(changeSince(points, "2026-01-01")).toBe(50);
    expect(changeSince(points, null)).toBe(50);
  });

  it("is null without games in the window", () => {
    expect(changeSince(points, "2026-12-20")).toBeNull();
    expect(changeSince([], null)).toBeNull();
  });
});

describe("windowPoints", () => {
  const points = [
    { playedAt: "2026-08-01T00:00:00Z", rating: 1000 },
    { playedAt: "2026-09-15T00:00:00Z", rating: 1020 },
  ];
  const now = "2026-12-22T00:00:00Z";

  it("runs the line flat from the last game to now", () => {
    expect(windowPoints(points, null, now)).toEqual([
      ...points,
      { playedAt: now, rating: 1020 },
    ]);
  });

  it("starts a range at the rating held before it, even with no games inside", () => {
    expect(windowPoints(points, "2026-10-01T00:00:00Z", now)).toEqual([
      { playedAt: "2026-10-01T00:00:00Z", rating: 1020 },
      { playedAt: now, rating: 1020 },
    ]);
  });

  it("draws nothing for a pod without games", () => {
    expect(windowPoints([], null, now)).toEqual([]);
  });
});
