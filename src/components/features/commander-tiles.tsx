import { CommanderArt } from "@/components/ui/commander-art";
import { ColorIdentity } from "@/components/ui/mana-pip";
import type { DeckWithStats } from "@/types";

type CommanderTilesProps = {
  decks: Pick<DeckWithStats, "id" | "commanderName" | "colorIdentity" | "stats">[];
};

/**
 * Your most played commanders as portrait art tiles, with WR and games
 * under each. Three across, also on a phone.
 */
export function CommanderTiles({ decks }: CommanderTilesProps) {
  return (
    <div className="grid grid-cols-3 gap-2">
      {decks.map((deck) => (
        <div key={deck.id} className="min-w-0 space-y-1" data-testid="top-commander">
          <CommanderArt commanderName={deck.commanderName} className="h-36 w-full sm:h-44">
            {deck.colorIdentity.length > 0 && (
              <ColorIdentity colors={deck.colorIdentity} size="sm" className="mb-0.5" />
            )}
            <p className="truncate text-xs font-semibold text-white drop-shadow">{deck.commanderName}</p>
          </CommanderArt>
          <div className="flex items-baseline justify-between gap-1 px-0.5">
            <span className="font-display text-sm font-semibold tabular-nums text-text-1">
              {deck.stats.winRate}% <span className="text-xs font-normal text-text-3">WR</span>
            </span>
            <span className="text-xs tabular-nums text-text-3">
              {deck.stats.gamesPlayed} {deck.stats.gamesPlayed === 1 ? "game" : "games"}
            </span>
          </div>
        </div>
      ))}
    </div>
  );
}
