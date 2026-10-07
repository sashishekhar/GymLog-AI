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

import { GlassChartTooltip } from "@/components/progress/chart-tooltip";
import {
  CHART_DEFAULTS,
  CHART_PALETTE,
} from "@/components/progress/chart-config";
import { bucketLabel, bucketTitle, fmt } from "@/lib/analytics-format";
import type { WeightPoint } from "@/lib/analytics-types";

/**
 * Body weight over time. Measurements moved to a table: plotting centimetres
 * on a second axis next to kilograms made both unreadable, and the old
 * "Mar 3"-string x-axis sorted dates through `new Date("Mar 3")` — invalid
 * in some browsers and blind to the year.
 */
export function BodyCompositionChart({ weight }: { weight: WeightPoint[] }) {
  // Several weigh-ins on one day: keep the last one.
  const byDay = new Map<string, number>();
  for (const w of weight) byDay.set(w.day, w.weightKg);
  const points = Array.from(byDay, ([day, weightKg]) => ({ day, weightKg }));

  return (
    <div className="h-56 w-full">
      <ResponsiveContainer width="100%" height="100%">
        <LineChart
          data={points}
          margin={{ top: 8, right: 8, left: 0, bottom: 0 }}
        >
          <CartesianGrid
            strokeDasharray="3 3"
            stroke={CHART_DEFAULTS.gridStroke}
            vertical={false}
          />
          <XAxis
            dataKey="day"
            tickFormatter={(day: string) => bucketLabel(day, "day")}
            tick={{ fill: CHART_DEFAULTS.tickColor, fontSize: 11 }}
            axisLine={false}
            tickLine={false}
            minTickGap={24}
          />
          <YAxis
            domain={[
              (min: number) => Math.floor(min - 1),
              (max: number) => Math.ceil(max + 1),
            ]}
            tickFormatter={(v: number) => fmt(v)}
            tick={{ fill: CHART_DEFAULTS.tickColor, fontSize: 11 }}
            axisLine={false}
            tickLine={false}
            width={CHART_DEFAULTS.axisWidth}
          />
          <Tooltip
            cursor={{
              stroke: CHART_PALETTE[0],
              strokeWidth: 1,
              strokeOpacity: 0.4,
            }}
            content={
              <GlassChartTooltip
                formatLabel={(day) => bucketTitle(String(day), "day")}
                formatValue={(v) => `${fmt(Number(v))} kg`}
              />
            }
          />
          <Line
            type="monotone"
            dataKey="weightKg"
            name="Weight"
            stroke={CHART_PALETTE[0]}
            strokeWidth={CHART_DEFAULTS.lineWidth}
            dot={
              points.length <= 31
                ? {
                    r: CHART_DEFAULTS.dotRadius,
                    fill: CHART_PALETTE[0],
                    strokeWidth: 0,
                  }
                : false
            }
            activeDot={{
              r: CHART_DEFAULTS.activeDotRadius,
              fill: CHART_PALETTE[0],
              stroke: "#0a0c10",
              strokeWidth: 2,
            }}
            isAnimationActive={false}
          />
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}
