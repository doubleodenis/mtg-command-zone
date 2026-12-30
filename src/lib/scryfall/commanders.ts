import "server-only";
import { logger } from "@/lib/logger";
import type { CommanderImageSize, ScryfallCard } from "./api";
import {
  buildCommanderIndex,
  findCommander,
  searchCommanderIndex,
  type CommanderEntry,
} from "./commander-index";
import entries from "./commanders.json";

const index = buildCommanderIndex(entries as CommanderEntry[]);

const SCRYFALL_API = "https://api.scryfall.com";
const DAY_IN_SECONDS = 60 * 60 * 24;

/**
 * Searches our own copy of the commander list. Scryfall is asked only when
 * nothing matches, for cards newer than the copy.
 */
export async function findCommanders(query: string, limit: number): Promise<ScryfallCard[]> {
  const matches = searchCommanderIndex(index, query, limit);
  if (matches.length > 0) {
    return matches.map(([name, id, colors, typeLine]) => ({
      id,
      name,
      type_line: typeLine,
      color_identity: [...colors],
    }));
  }
  return searchScryfall(query, limit);
}

async function searchScryfall(query: string, limit: number): Promise<ScryfallCard[]> {
  // Letters and digits only, so what's typed can't act as search syntax
  const words = query.match(/[\p{L}\p{N}]+/gu) ?? [];
  if (words.join("").length < 3) return [];
  const q = ["is:commander", ...words.map((word) => `name:${word}`)].join(" ");
  try {
    const response = await fetch(
      `${SCRYFALL_API}/cards/search?q=${encodeURIComponent(q)}&order=edhrec`,
      {
        headers: { "User-Agent": "CommandZone/1.0", Accept: "application/json" },
        next: { revalidate: DAY_IN_SECONDS },
        signal: AbortSignal.timeout(4000),
      },
    );
    if (response.status === 404) return [];
    if (!response.ok) throw new Error(`Scryfall answered ${response.status}`);
    const page: { data: ScryfallCard[] } = await response.json();
    return page.data.slice(0, limit).map(({ id, name, type_line, color_identity }) => ({
      id,
      name,
      type_line,
      color_identity,
    }));
  } catch (error) {
    // Our own list already had no match, so "no commanders" stands
    logger.error("Scryfall search failed", error instanceof Error ? error : undefined);
    return [];
  }
}

/** Where a commander's picture lives. Scryfall's image host has no rate limit; its API does. */
export function commanderImageLocation(name: string, size: CommanderImageSize): string {
  const id = findCommander(index, name)?.[1];
  return id
    ? `https://cards.scryfall.io/${size}/front/${id[0]}/${id[1]}/${id}.jpg`
    : `${SCRYFALL_API}/cards/named?exact=${encodeURIComponent(name)}&format=image&version=${size}`;
}
