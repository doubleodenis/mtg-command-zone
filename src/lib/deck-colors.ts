import type { DeckSummary } from "@/types";

export type DeckColor = "W" | "U" | "B" | "R" | "G";
export type DeckColorCounts = Record<DeckColor, number>;

/**
 * How many decks run each color. Every deck counts once, however many games
 * it has been in, so the numbers describe the collection, not what gets
 * played. Colorless decks count toward no color.
 */
export function countDeckColors(
  decks: Pick<DeckSummary, "colorIdentity">[],
): DeckColorCounts {
  const counts: DeckColorCounts = { W: 0, U: 0, B: 0, R: 0, G: 0 };
  for (const deck of decks) {
    for (const color of Object.keys(counts) as DeckColor[]) {
      if (deck.colorIdentity.includes(color)) counts[color] += 1;
    }
  }
  return counts;
}
