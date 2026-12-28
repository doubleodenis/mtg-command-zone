import { describe, expect, it } from "vitest";
import { calculateStreaks } from "@/lib/streaks";

const results = (s: string) => [...s].map((c) => c === "W");

describe("calculateStreaks", () => {
  it.each([
    ["", 0, 0],
    ["W", 1, 1],
    ["L", -1, 0],
    ["WWLW", 1, 2],
    ["LWWWLL", -2, 3],
    ["LLWWW", 3, 3],
  ])("%s", (games, current, longestWin) => {
    expect(calculateStreaks(results(games))).toEqual({ current, longestWin });
  });
});
