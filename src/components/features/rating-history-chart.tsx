"use client";

import {
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

export type RatingSeries = {
  /** Pod name, shown in the legend and tooltip */
  name: string;
  color: string;
  /** Rating after each game, oldest first */
  points: { playedAt: string; rating: number }[];
};

type RatingHistoryChartProps = {
  series: RatingSeries[];
  height?: number;
  /** Hide axes and grid, for a small sparkline */
  sparkline?: boolean;
};

const shortDate = (iso: string) =>
  new Date(iso).toLocaleDateString("en-US", { month: "short", day: "numeric" });

/**
 * Rating after each game, one line per pod, over time. With sparkline it
 * draws a single bare line for a small inline trend.
 */
export function RatingHistoryChart({
  series,
  height = 220,
  sparkline = false,
}: RatingHistoryChartProps) {
  // One row per date, a column per pod, so lines share the time axis.
  const byDate = new Map<string, Record<string, number | string>>();
  for (const s of series) {
    for (const p of s.points) {
      const row = byDate.get(p.playedAt) ?? { playedAt: p.playedAt };
      row[s.name] = p.rating;
      byDate.set(p.playedAt, row);
    }
  }
  const data = [...byDate.values()].sort((a, b) =>
    String(a.playedAt).localeCompare(String(b.playedAt)),
  );

  // The chart sits in an absolutely placed box, so its drawn width can
  // never hold its column open while it catches up with a resize.
  return (
    <div className="relative min-w-0" style={{ height }}>
      <div className="absolute inset-0">
        <ResponsiveContainer width="100%" height={height}>
          <LineChart
            data={data}
            margin={
              sparkline
                ? { top: 2, right: 2, bottom: 2, left: 2 }
                : { top: 8, right: 8, bottom: 0, left: -12 }
            }
          >
            {!sparkline && (
              <CartesianGrid stroke="rgba(255,255,255,0.06)" vertical={false} />
            )}
            <XAxis
              dataKey="playedAt"
              hide={sparkline}
              tickFormatter={shortDate}
              tick={{ fill: "#7c8499", fontSize: 11 }}
              axisLine={false}
              tickLine={false}
              minTickGap={32}
            />
            <YAxis
              hide={sparkline}
              domain={["dataMin - 20", "dataMax + 20"]}
              tick={{ fill: "#7c8499", fontSize: 11 }}
              axisLine={false}
              tickLine={false}
              width={48}
            />
            {!sparkline && (
              <Tooltip
                contentStyle={{
                  background: "#0b0f1a",
                  border: "1px solid rgba(255,255,255,0.1)",
                  borderRadius: 8,
                  fontSize: 12,
                }}
                labelFormatter={(v) => shortDate(String(v))}
              />
            )}
            {series.map((s) => (
              <Line
                key={s.name}
                type="monotone"
                dataKey={s.name}
                stroke={s.color}
                strokeWidth={sparkline ? 1.5 : 2}
                dot={false}
                connectNulls
                isAnimationActive={false}
              />
            ))}
          </LineChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}
