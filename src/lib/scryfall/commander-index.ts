/**
 * Name matching over the commander list. Pure functions; the list itself is
 * loaded in commanders.ts.
 */

/** Name, Scryfall id, color identity ("WUB") and type line. Most played first. */
export type CommanderEntry = [name: string, id: string, colors: string, typeLine: string];

type IndexedCommander = {
  entry: CommanderEntry;
  /** Normalized full name, and each face of a double-faced card */
  names: string[];
  words: string[];
  /** The name with no spaces, so "ur dragon" and "urdragon" both match */
  compact: string;
};

export type CommanderIndex = IndexedCommander[];

/** Lowercase, without accents or punctuation: "Jötun Grunt's" → "jotun grunts" */
export function normalizeName(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f'’]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

export function buildCommanderIndex(entries: CommanderEntry[]): CommanderIndex {
  return entries.map((entry) => {
    const full = normalizeName(entry[0]);
    return {
      entry,
      names: [...new Set([full, ...entry[0].split(" // ").map(normalizeName)])],
      words: full.split(" "),
      compact: full.replaceAll(" ", ""),
    };
  });
}

/**
 * Commanders matching what was typed, best first: names that start with it,
 * then names with every typed word in any order. When there are none, names
 * containing it anywhere, then names a typo or two away. Ties keep the list's
 * order, most played first.
 */
export function searchCommanderIndex(
  index: CommanderIndex,
  query: string,
  limit: number,
): CommanderEntry[] {
  const term = normalizeName(query);
  if (term.length < 2) return [];
  const words = term.split(" ");
  const compact = term.replaceAll(" ", "");

  const exact = rank(index, limit, (commander) => {
    if (commander.names.includes(term)) return 0;
    if (commander.names.some((name) => name.startsWith(term))) return 1;
    if (words.every((word) => commander.words.some((other) => other.startsWith(word)))) return 2;
    return null;
  });
  if (exact.length > 0) return exact;

  return rank(index, limit, (commander) => {
    if (commander.compact.includes(compact)) return 0;
    let total = 0;
    for (const word of words) {
      const allowed = allowedTypos(word);
      let best = Infinity;
      for (const other of commander.words) {
        best = Math.min(best, prefixDistance(word, other, allowed));
        if (best === 0) break;
      }
      if (best > allowed) return null;
      total += best;
    }
    return total;
  });
}

/** Finds a commander by its full name or either face's name. */
export function findCommander(index: CommanderIndex, name: string): CommanderEntry | null {
  const term = normalizeName(name);
  return (
    index.find((commander) => commander.names[0] === term)?.entry ??
    index.find((commander) => commander.names.includes(term))?.entry ??
    null
  );
}

function rank(
  index: CommanderIndex,
  limit: number,
  score: (commander: IndexedCommander) => number | null,
): CommanderEntry[] {
  const hits: Array<{ entry: CommanderEntry; score: number }> = [];
  for (const commander of index) {
    const value = score(commander);
    if (value !== null) hits.push({ entry: commander.entry, score: value });
  }
  // sort() is stable, so equal scores keep the list's order
  return hits
    .sort((a, b) => a.score - b.score)
    .slice(0, limit)
    .map((hit) => hit.entry);
}

/** Short words must match; a typo in three letters could be anything. */
function allowedTypos(word: string): number {
  if (word.length < 4) return 0;
  return word.length < 7 ? 1 : 2;
}

/**
 * Typos between `typed` and the closest beginning of `word`, so a half-typed
 * name still matches. A missing, extra, wrong or swapped letter is one typo.
 */
function prefixDistance(typed: string, word: string, max: number): number {
  if (word.length < typed.length - max) return Infinity;
  const target = word.slice(0, typed.length + max);
  let beforePrevious: number[] = [];
  let previous = Array.from({ length: target.length + 1 }, (_, j) => j);
  for (let i = 1; i <= typed.length; i++) {
    const current = [i];
    for (let j = 1; j <= target.length; j++) {
      const same = typed[i - 1] === target[j - 1];
      current[j] = Math.min(
        previous[j] + 1,
        current[j - 1] + 1,
        previous[j - 1] + (same ? 0 : 1),
      );
      if (i > 1 && j > 1 && typed[i - 1] === target[j - 2] && typed[i - 2] === target[j - 1]) {
        current[j] = Math.min(current[j], beforePrevious[j - 2] + 1);
      }
    }
    beforePrevious = previous;
    previous = current;
  }
  return Math.min(...previous);
}
