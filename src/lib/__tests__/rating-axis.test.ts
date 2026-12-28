import { describe, expect, it } from "vitest";
import { ratingAxis } from "@/lib/rating-axis";

describe("ratingAxis", () => {
  it("fits close ratings instead of starting at 0", () => {
    expect(ratingAxis([995, 984, 974, 1016, 1010, 1035])).toEqual({
      domain: [960, 1040],
      ticks: [960, 980, 1000, 1020, 1040],
    });
  });

  it("keeps some room when the ratings are the same", () => {
    const { domain } = ratingAxis([1000, 1000]);
    expect(domain[1] - domain[0]).toBeGreaterThanOrEqual(20);
  });

  it.each([[[700, 1450]], [[1000, 1001]], [[812, 1090]], [[0, 9000]]])(
    "covers %j with a handful of round ticks",
    (ratings) => {
      const { domain, ticks } = ratingAxis(ratings);
      expect(domain[0]).toBeLessThanOrEqual(Math.min(...ratings));
      expect(domain[1]).toBeGreaterThanOrEqual(Math.max(...ratings));
      expect(ticks[0]).toBe(domain[0]);
      expect(ticks.at(-1)).toBe(domain[1]);
      expect(ticks.length).toBeLessThanOrEqual(6);
      expect(ticks.length).toBeGreaterThanOrEqual(3);
    },
  );
});
