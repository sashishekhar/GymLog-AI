"use client";

import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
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
import {
  bucketLabel,
  bucketTitle,
  compact,
  grouped,
} from "@/lib/analytics-format";
import type { VolumePayload } from "@/lib/analytics-types";

/** Volume per day / week / month. The in-progress bucket is drawn faded so a
 *  half-finished week doesn't read as a drop. */
export function VolumeTrendChart({ data }: { data: VolumePayload }) {
  return (
    <div className="h-64 w-full">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart
          data={data.series}
          margin={{ top: 8, right: 4, left: 0, bottom: 0 }}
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
            tickFormatter={(v: number) => compact(v)}
            tick={{ fill: CHART_DEFAULTS.tickColor, fontSize: 11 }}
            axisLine={false}
            tickLine={false}
            width={CHART_DEFAULTS.axisWidth + 4}
            allowDecimals={false}
          />
          <Tooltip
            cursor={{ fill: "rgba(255,255,255,0.04)" }}
            content={
              <GlassChartTooltip
                formatLabel={(key) =>
                  bucketTitle(String(key), data.bucket) +
                  (key === data.currentKey ? " (so far)" : "")
                }
                formatValue={(v) => `${grouped(Number(v))} kg`}
              />
            }
          />
          <Bar
            dataKey="volume"
            name="Volume"
            radius={[6, 6, 0, 0]}
            maxBarSize={40}
          >
            {data.series.map((point) => (
              <Cell
                key={point.key}
                fill={CHART_PALETTE[0]}
                fillOpacity={point.key === data.currentKey ? 0.35 : 0.9}
              />
            ))}
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
