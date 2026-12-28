import { describe, expect, it } from "vitest";
import { countDeckColors } from "@/lib/deck-colors";

describe("countDeckColors", () => {
  it("counts each deck once per color", () => {
    expect(
      countDeckColors([
        { colorIdentity: ["W", "U", "B", "G"] },
        { colorIdentity: ["R"] },
        { colorIdentity: ["W", "B", "R"] },
      ]),
    ).toEqual({ W: 2, U: 1, B: 2, R: 2, G: 1 });
  });

  it("gives colorless decks no color", () => {
    expect(countDeckColors([{ colorIdentity: [] }])).toEqual({ W: 0, U: 0, B: 0, R: 0, G: 0 });
  });
});
