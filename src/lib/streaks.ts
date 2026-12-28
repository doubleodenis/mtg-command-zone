export type Streaks = {
  /** Results in a row up to the latest game: 3 is three wins, -2 two losses */
  current: number;
  /** Most wins in a row */
  longestWin: number;
};

/** Streaks over a player's results, oldest first. */
export function calculateStreaks(wins: boolean[]): Streaks {
  let current = 0;
  let longestWin = 0;
  for (const isWin of wins) {
    if (isWin) current = current > 0 ? current + 1 : 1;
    else current = current < 0 ? current - 1 : -1;
    longestWin = Math.max(longestWin, current);
  }
  return { current, longestWin };
}
