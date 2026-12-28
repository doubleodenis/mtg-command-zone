'use client'

import {
  Radar,
  RadarChart,
  PolarGrid,
  PolarAngleAxis,
  PolarRadiusAxis,
  ResponsiveContainer,
  Tooltip,
} from 'recharts'
import type { DeckColor, DeckColorCounts } from '@/lib/deck-colors'

type ColorRadarChartProps = {
  /** Decks that run each color */
  colors: DeckColorCounts
  deckCount: number
  height?: number
  className?: string
}

// Color names for display
const COLOR_NAMES: Record<DeckColor, string> = {
  W: 'White',
  U: 'Blue',
  B: 'Black',
  R: 'Red',
  G: 'Green',
}

/**
 * Radar chart of the colors a player's decks run, one point per color.
 */
export function ColorRadarChart({
  colors,
  deckCount,
  height = 250,
  className,
}: ColorRadarChartProps) {
  // Transform data for the radar chart - order in WUBRG sequence
  const chartData = (['W', 'U', 'B', 'R', 'G'] as const).map((color) => ({
    name: COLOR_NAMES[color],
    value: colors[color],
    percentage: deckCount > 0 ? Math.round((colors[color] / deckCount) * 100) : 0,
  }))

  // Find the max value for the domain
  const maxValue = Math.max(...Object.values(colors), 1)

  return (
    <div className={className}>
      <ResponsiveContainer width="100%" height={height}>
        <RadarChart cx="50%" cy="50%" outerRadius="70%" data={chartData}>
          <PolarGrid stroke="#222228" />
          <PolarAngleAxis
            dataKey="name"
            tick={{ fill: '#8a929f', fontSize: 12 }}
            tickLine={{ stroke: '#222228' }}
          />
          <PolarRadiusAxis
            angle={90}
            domain={[0, maxValue]}
            tick={false}
            axisLine={false}
          />
          <Radar
            name="Decks"
            dataKey="value"
            stroke="#aa28d8"
            fill="#aa28d8"
            fillOpacity={0.4}
            strokeWidth={2}
          />
          <Tooltip
            content={({ active, payload }) => {
              if (active && payload && payload.length) {
                const data = payload[0].payload
                return (
                  <div className="bg-surface border border-card-border rounded-lg px-3 py-2 shadow-lg">
                    <p className="text-sm font-medium text-text-1">{data.name}</p>
                    <p className="text-xs text-text-2">
                      {data.value} of {deckCount} {deckCount === 1 ? 'deck' : 'decks'} ({data.percentage}%)
                    </p>
                  </div>
                )
              }
              return null
            }}
          />
        </RadarChart>
      </ResponsiveContainer>
    </div>
  )
}
