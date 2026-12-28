import { cn } from "@/lib/utils";
import { getPentagramEnemies } from "@/types/format";

const SEATS = [0, 1, 2, 3, 4];

/** Seat 1 at the top, then clockwise. x and y are percentages of the box. */
const POSITIONS = SEATS.map((seat) => {
  const angle = ((-90 + seat * 72) * Math.PI) / 180;
  return { x: 50 + 36 * Math.cos(angle), y: 53.5 + 35.5 * Math.sin(angle) };
});

/** The five pairs of enemies: every seat and the one two places on */
const RIVALRIES = SEATS.map((seat) => [seat, (seat + 2) % 5] as const);

interface PentagramTableProps {
  /** What sits at each seat, in seat order */
  children: React.ReactNode[];
  /** The seat whose two enemy lines stand out, usually the viewer's */
  focusSeat?: number | null;
  className?: string;
}

/**
 * The five Pentagram seats as they sit around the table. A line joins each
 * pair of enemies, which draws the star; seats side by side are neighbours.
 */
export function PentagramTable({ children, focusSeat = null, className }: PentagramTableProps) {
  const isFocused = (pair: readonly [number, number]) =>
    focusSeat !== null && pair.includes(focusSeat) && getPentagramEnemies(focusSeat).some((e) => pair.includes(e));
  // The highlighted lines are drawn last, over the others
  const lines = [...RIVALRIES].sort((a, b) => Number(isFocused(a)) - Number(isFocused(b)));

  return (
    <div className={cn("relative mx-auto aspect-[100/108] w-full", className)}>
      <svg
        viewBox="0 0 100 100"
        preserveAspectRatio="none"
        className="absolute inset-0 h-full w-full"
        aria-hidden
      >
        {lines.map((pair) => {
          const [a, b] = pair;
          return (
            <line
              key={a}
              x1={POSITIONS[a].x}
              y1={POSITIONS[a].y}
              x2={POSITIONS[b].x}
              y2={POSITIONS[b].y}
              vectorEffect="non-scaling-stroke"
              strokeWidth={isFocused(pair) ? 2 : 1.5}
              className={isFocused(pair) ? "stroke-loss" : "stroke-text-3/70"}
            />
          );
        })}
      </svg>
      <ol aria-label="Seating order" className="contents">
        {SEATS.map((seat) => (
          <li
            key={seat}
            className="absolute w-[27%] -translate-x-1/2 -translate-y-1/2"
            style={{ left: `${POSITIONS[seat].x}%`, top: `${POSITIONS[seat].y}%` }}
          >
            {children[seat]}
          </li>
        ))}
      </ol>
    </div>
  );
}
