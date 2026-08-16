"use client";

import {
  LineChart,
  Line,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  ComposedChart,
} from "recharts";
import { GlassChartTooltip } from "@/components/progress/chart-tooltip";
import {
  CHART_DEFAULTS,
  CHART_PALETTE,
} from "@/components/progress/chart-config";

interface VolumeTrendData {
  weeklyTrend: Array<{ week: string; volume: number }>;
  monthlyTrend: Array<{ month: string; volume: number }>;
}

interface VolumeTrendChartProps {
  data: VolumeTrendData;
  timeRange: string;
}

export function VolumeTrendChart({ data, timeRange }: VolumeTrendChartProps) {
  const weeklyData = data.weeklyTrend.map((d, i) => ({
    label: d.week,
    volume: d.volume,
    index: i,
  }));

  const monthlyData = data.monthlyTrend.map((d, i) => ({
    label: d.month,
    volume: d.volume,
    index: i,
  }));

  const showWeekly = timeRange === "7d" || timeRange === "30d";
  const showMonthly = timeRange !== "7d";

  if (!showWeekly && !showMonthly) {
    return null;
  }

  return (
    <div style={{ width: "100%", height: 300 }}>
      <ResponsiveContainer width="100%" height="100%">
        {showWeekly && showMonthly ? (
          <ComposedChart
            data={monthlyData}
            margin={{ top: 10, right: 10, left: 0, bottom: 0 }}
          >
            <CartesianGrid
              strokeDasharray="3 3"
              stroke="rgba(255,255,255,0.08)"
              vertical={false}
            />
            <XAxis
              dataKey="label"
              tick={{ fill: "#94a3b8", fontSize: 12 }}
              axisLine={false}
              tickLine={false}
              width={CHART_DEFAULTS.axisWidth}
            />
            <YAxis
              tick={{ fill: "#94a3b8", fontSize: 12 }}
              axisLine={false}
              tickLine={false}
              width={CHART_DEFAULTS.axisWidth}
              tickFormatter={(value) =>
                value >= 1000
                  ? `${(value / 1000).toFixed(1)}k`
                  : value.toString()
              }
            />
            <Tooltip
              content={<GlassChartTooltip />}
              cursor={{ stroke: "#eeff00", strokeWidth: 1 }}
            />
            <Line
              type="monotone"
              dataKey="volume"
              stroke={CHART_PALETTE[0]}
              strokeWidth={CHART_DEFAULTS.lineWidth}
              dot={false}
              activeDot={{
                r: CHART_DEFAULTS.activeDotRadius,
                fill: CHART_PALETTE[0],
                stroke: "#0a0c10",
                strokeWidth: 2,
              }}
              name="Monthly"
            />
            <Bar
              dataKey="volume"
              fill={CHART_PALETTE[1]}
              radius={[4, 4, 0, 0]}
              name="Weekly"
            />
          </ComposedChart>
        ) : showWeekly ? (
          <BarChart
            data={weeklyData}
            margin={{ top: 10, right: 10, left: 0, bottom: 0 }}
            layout="vertical"
          >
            <CartesianGrid
              strokeDasharray="3 3"
              stroke="rgba(255,255,255,0.08)"
              horizontal={false}
            />
            <XAxis
              tick={{ fill: "#94a3b8", fontSize: 12 }}
              axisLine={false}
              tickLine={false}
              tickFormatter={(value) =>
                value >= 1000
                  ? `${(value / 1000).toFixed(1)}k`
                  : value.toString()
              }
            />
            <YAxis
              dataKey="label"
              type="category"
              tick={{ fill: "#94a3b8", fontSize: 12 }}
              axisLine={false}
              tickLine={false}
              width={CHART_DEFAULTS.axisWidth}
            />
            <Tooltip
              content={<GlassChartTooltip />}
              cursor={{ stroke: "#eeff00", strokeWidth: 1 }}
            />
            <Bar
              dataKey="volume"
              fill={CHART_PALETTE[0]}
              radius={[0, 4, 4, 0]}
            />
          </BarChart>
        ) : (
          <LineChart
            data={monthlyData}
            margin={{ top: 10, right: 10, left: 0, bottom: 0 }}
          >
            <CartesianGrid
              strokeDasharray="3 3"
              stroke="rgba(255,255,255,0.08)"
              vertical={false}
            />
            <XAxis
              dataKey="label"
              tick={{ fill: "#94a3b8", fontSize: 12 }}
              axisLine={false}
              tickLine={false}
              width={CHART_DEFAULTS.axisWidth}
            />
            <YAxis
              tick={{ fill: "#94a3b8", fontSize: 12 }}
              axisLine={false}
              tickLine={false}
              width={CHART_DEFAULTS.axisWidth}
              tickFormatter={(value) =>
                value >= 1000
                  ? `${(value / 1000).toFixed(1)}k`
                  : value.toString()
              }
            />
            <Tooltip
              content={<GlassChartTooltip />}
              cursor={{ stroke: "#eeff00", strokeWidth: 1 }}
            />
            <Line
              type="monotone"
              dataKey="volume"
              stroke={CHART_PALETTE[0]}
              strokeWidth={CHART_DEFAULTS.lineWidth}
              dot={{ r: CHART_DEFAULTS.dotRadius, fill: CHART_PALETTE[0] }}
              activeDot={{
                r: CHART_DEFAULTS.activeDotRadius,
                fill: CHART_PALETTE[0],
                stroke: "#0a0c10",
                strokeWidth: 2,
              }}
            />
          </LineChart>
        )}
      </ResponsiveContainer>
    </div>
  );
}
