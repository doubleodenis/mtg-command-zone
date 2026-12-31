// Commander search and card art, for the browser and the server.
//
// Both go through our own /api/commanders routes. Scryfall's API allows 2
// requests a second and shuts a visitor out for 30 seconds past that, which
// one page of card art is enough to do; its error reply then shows up in the
// browser as a CORS error.

export interface ScryfallCard {
  id: string;
  name: string;
  type_line: string;
  color_identity: string[];
}

export const COMMANDER_IMAGE_SIZES = ["small", "normal", "large", "art_crop", "border_crop"] as const;
export type CommanderImageSize = (typeof COMMANDER_IMAGE_SIZES)[number];

/**
 * Commanders matching a name, typos included, best match first.
 * Throws when the search itself fails, so callers can tell that from no match.
 */
export async function searchCommanders(query: string): Promise<ScryfallCard[]> {
  const term = query.trim();
  if (term.length < 2) return [];

  const response = await fetch(`/api/commanders/search?q=${encodeURIComponent(term)}`);
  if (!response.ok) throw new Error(`Commander search failed: ${response.status}`);
  const { commanders }: { commanders: ScryfallCard[] } = await response.json();
  return commanders;
}

/** Image URL for a commander's card, from its exact name. */
export function buildCommanderImageUrl(
  commanderName: string,
  size: CommanderImageSize = "normal",
): string {
  return `/api/commanders/art?name=${encodeURIComponent(commanderName)}&size=${size}`;
}
