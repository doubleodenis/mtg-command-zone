/**
 * Rebuilds src/lib/scryfall/commanders.json, the list of every legal commander
 * that search and card art are served from. Run it after a set release:
 *
 *   npm run commanders:refresh
 *
 * Reads Scryfall's search pages one at a time, under its limit of 2 a second.
 */
import { writeFileSync } from "node:fs";
import path from "node:path";
import type { CommanderEntry } from "../src/lib/scryfall/commander-index";

const OUTPUT = path.resolve(__dirname, "../src/lib/scryfall/commanders.json");
const PAGE_DELAY_MS = 600;

type SearchPage = {
  has_more: boolean;
  next_page?: string;
  total_cards: number;
  data: Array<{ id: string; name: string; type_line: string; color_identity: string[] }>;
};

async function main() {
  const entries: CommanderEntry[] = [];
  let total = 0;
  // Most played first: the list's order is the ranking between equal matches
  let url: string | undefined =
    "https://api.scryfall.com/cards/search?q=is%3Acommander+game%3Apaper&order=edhrec";

  while (url) {
    const response: Response = await fetch(url, {
      headers: { "User-Agent": "CommandZone/1.0", Accept: "application/json" },
    });
    if (!response.ok) throw new Error(`Scryfall answered ${response.status}; nothing was written`);
    const page: SearchPage = await response.json();
    total = page.total_cards;
    for (const card of page.data) {
      entries.push([card.name, card.id, card.color_identity.join(""), card.type_line]);
    }
    url = page.has_more ? page.next_page : undefined;
    if (url) await new Promise((resolve) => setTimeout(resolve, PAGE_DELAY_MS));
  }

  if (entries.length === 0 || entries.length !== total) {
    throw new Error(`Expected ${total} commanders, got ${entries.length}; nothing was written`);
  }
  // One commander a line, so a refresh reads well in a diff
  writeFileSync(OUTPUT, `[\n${entries.map((entry) => JSON.stringify(entry)).join(",\n")}\n]\n`);
  console.log(`Wrote ${entries.length} commanders`);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
