"use client";

import {
  Bar,
  CartesianGrid,
  ComposedChart,
  Legend,
  Line,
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
import { bucketLabel, bucketTitle, fmt, grouped } from "@/lib/analytics-format";
import type { NutritionPayload } from "@/lib/analytics-types";

/**
 * Calories (bars, left axis) and protein (line, right axis) per logged day —
 * or per week as the average of the logged days. Unlogged days are gaps,
 * not zero-calorie bars, and weekly points are daily averages rather than
 * the 7× weekly totals the old chart plotted on the same "Calories" axis.
 */
export function NutritionChart({ data }: { data: NutritionPayload }) {
  return (
    <div className="h-64 w-full">
      <ResponsiveContainer width="100%" height="100%">
        <ComposedChart
          data={data.series}
          margin={{ top: 8, right: 0, left: 0, bottom: 0 }}
        >
          <CartesianGrid
            strokeDasharray="3 3"
            stroke={CHART_DEFAULTS.gridStroke}
            vertical={false}
          />
          <XAxis
            dataKey="key"
            tickFormatter={(key: string) => bucketLabel(key, data.bucket)}
            tick={{ fill: CHART_DEFAULTS.tickColor, fontSize: 11 }}
            axisLine={false}
            tickLine={false}
            minTickGap={12}
          />
          <YAxis
            yAxisId="kcal"
            tickFormatter={(v: number) => grouped(v)}
            tick={{ fill: CHART_DEFAULTS.tickColor, fontSize: 11 }}
            axisLine={false}
            tickLine={false}
            width={CHART_DEFAULTS.axisWidth + 8}
            allowDecimals={false}
          />
          <YAxis
            yAxisId="g"
            orientation="right"
            tickFormatter={(v: number) => `${Math.round(v)}g`}
            tick={{ fill: CHART_DEFAULTS.tickColor, fontSize: 11 }}
            axisLine={false}
            tickLine={false}
            width={CHART_DEFAULTS.axisWidth}
            allowDecimals={false}
          />
          <Tooltip
            cursor={{ fill: "rgba(255,255,255,0.04)" }}
            content={
              <GlassChartTooltip
                formatLabel={(key) =>
                  bucketTitle(String(key), data.bucket) +
                  (data.bucket === "week" ? " · daily avg" : "")
                }
                formatValue={(v, name) =>
                  name === "Calories"
                    ? `${grouped(Number(v))} kcal`
                    : `${fmt(Number(v))} g`
                }
              />
            }
          />
          <Legend
            verticalAlign="top"
            align="right"
            height={28}
            iconType="circle"
            iconSize={8}
            wrapperStyle={{ fontSize: 12, color: CHART_DEFAULTS.tickColor }}
          />
          <Bar
            yAxisId="kcal"
            dataKey="calories"
            name="Calories"
            fill={CHART_PALETTE[0]}
            fillOpacity={0.85}
            radius={[6, 6, 0, 0]}
            maxBarSize={28}
          />
          <Line
            yAxisId="g"
            type="monotone"
            dataKey="protein"
            name="Protein"
            stroke={CHART_PALETTE[1]}
            strokeWidth={CHART_DEFAULTS.lineWidth}
            dot={{ r: 2.5, fill: CHART_PALETTE[1], strokeWidth: 0 }}
            activeDot={{
              r: CHART_DEFAULTS.activeDotRadius,
              fill: CHART_PALETTE[1],
              stroke: "#0a0c10",
              strokeWidth: 2,
            }}
            connectNulls
            isAnimationActive={false}
          />
        </ComposedChart>
      </ResponsiveContainer>
    </div>
  );
}
