export type RatingAxis = { domain: [number, number]; ticks: number[] };

const STEPS = [5, 10, 20, 25, 50, 100, 200, 250, 500];
/** Keeps a one or two point difference from looking like a landslide */
const MIN_SPAN = 20;
const MAX_INTERVALS = 5;

/**
 * A rating axis fitted to the ratings shown, on round numbers. Ratings sit
 * around 1000 and move by tens, so an axis from 0 flattens every line.
 */
export function ratingAxis(ratings: number[]): RatingAxis {
  if (ratings.length === 0) return { domain: [980, 1020], ticks: [980, 1000, 1020] };

  let min = Math.min(...ratings);
  let max = Math.max(...ratings);
  const missing = MIN_SPAN - (max - min);
  if (missing > 0) {
    min -= missing / 2;
    max += missing / 2;
  }

  const fit = (step: number) =>
    [Math.floor(min / step) * step, Math.ceil(max / step) * step] as [number, number];
  const step =
    STEPS.find((s) => {
      const [low, high] = fit(s);
      return (high - low) / s <= MAX_INTERVALS;
    }) ?? Math.ceil((max - min) / MAX_INTERVALS / 500) * 500 + 500;

  const domain = fit(step);
  const ticks: number[] = [];
  for (let t = domain[0]; t <= domain[1]; t += step) ticks.push(t);
  return { domain, ticks };
}
