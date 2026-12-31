import { describe, expect, it } from "vitest";
import { buildCommanderIndex, findCommander, searchCommanderIndex, type CommanderEntry } from "./commander-index";
import entries from "./commanders.json";

const index = buildCommanderIndex(entries as CommanderEntry[]);
const search = (query: string) => searchCommanderIndex(index, query, 8).map(([name]) => name);

describe("searchCommanderIndex", () => {
  it.each([
    ["edgar mar", "Edgar Markov"],
    ["praetors voice", "Atraxa, Praetors' Voice"],
    ["mob boss krenko", "Krenko, Mob Boss"],
    ["urdragon", "The Ur-Dragon"],
  ])("finds %s", (query, name) => {
    expect(search(query)).toContain(name);
  });

  it.each([
    ["atrxa", "Atraxa, Praetors' Voice"],
    ["krekno", "Krenko, Mob Boss"],
    ["edgar markof", "Edgar Markov"],
    ["yurko", "Yuriko, the Tiger's Shadow"],
    ["meran of clan", "Meren of Clan Nel Toth"],
    ["kinan", "Kinnan, Bonder Prodigy"],
  ])("forgives the typo in %s", (query, name) => {
    expect(search(query)).toContain(name);
  });

  it("puts names that start with the query first", () => {
    expect(search("krenko")[0]).toMatch(/^Krenko/);
  });

  it("returns nothing for one letter, punctuation or nonsense", () => {
    expect(search("k")).toEqual([]);
    expect(search("!!")).toEqual([]);
    expect(search("qqzzxxw")).toEqual([]);
  });
});

describe("findCommander", () => {
  it("finds a double-faced card by its full name or either face", () => {
    const full = "Birgi, God of Storytelling // Harnfel, Horn of Bounty";
    for (const name of [full, "Birgi, God of Storytelling", "Harnfel, Horn of Bounty"]) {
      expect(findCommander(index, name)?.[0]).toBe(full);
    }
    expect(findCommander(index, "Not A Card")).toBeNull();
  });
});
