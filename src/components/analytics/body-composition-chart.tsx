"use client";

import {
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  Legend,
} from "recharts";
import { GlassChartTooltip } from "@/components/progress/chart-tooltip";
import {
  CHART_DEFAULTS,
  CHART_PALETTE,
} from "@/components/progress/chart-config";

interface BodyCompositionData {
  weight: Array<{ loggedAt: string; weightKg: number }>;
  measurements: Array<{
    loggedAt: string;
    chestCm: number | null;
    waistCm: number | null;
    armsCm: number | null;
    thighsCm: number | null;
    shouldersCm: number | null;
  }>;
}

interface BodyCompositionChartProps {
  data: BodyCompositionData;
}

const SERIES_CONFIG = [
  {
    key: "weightKg",
    name: "Weight (kg)",
    color: CHART_PALETTE[0],
    yAxisId: "left",
  },
  {
    key: "chestCm",
    name: "Chest (cm)",
    color: CHART_PALETTE[1],
    yAxisId: "right",
  },
  {
    key: "waistCm",
    name: "Waist (cm)",
    color: CHART_PALETTE[2],
    yAxisId: "right",
  },
  {
    key: "armsCm",
    name: "Arms (cm)",
    color: CHART_PALETTE[3],
    yAxisId: "right",
  },
  {
    key: "thighsCm",
    name: "Thighs (cm)",
    color: CHART_PALETTE[4],
    yAxisId: "right",
  },
  {
    key: "shouldersCm",
    name: "Shoulders (cm)",
    color: CHART_PALETTE[5],
    yAxisId: "right",
  },
] as const;

export function BodyCompositionChart({ data }: BodyCompositionChartProps) {
  const allDates = new Set<string>();
  data.weight.forEach((w) =>
    allDates.add(
      new Date(w.loggedAt).toLocaleDateString(undefined, {
        month: "short",
        day: "numeric",
      }),
    ),
  );
  data.measurements.forEach((m) =>
    allDates.add(
      new Date(m.loggedAt).toLocaleDateString(undefined, {
        month: "short",
        day: "numeric",
      }),
    ),
  );

  const sortedDates = Array.from(allDates).sort(
    (a, b) => new Date(a).getTime() - new Date(b).getTime(),
  );

  interface ChartEntry {
    date: string;
    weightKg?: number;
    chestCm?: number | null;
    waistCm?: number | null;
    armsCm?: number | null;
    thighsCm?: number | null;
    shouldersCm?: number | null;
  }

  const chartData = sortedDates.map((date) => {
    const entry: ChartEntry = { date };
    const weightEntry = data.weight.find(
      (w) =>
        new Date(w.loggedAt).toLocaleDateString(undefined, {
          month: "short",
          day: "numeric",
        }) === date,
    );
    if (weightEntry) entry.weightKg = weightEntry.weightKg;

    const measureEntry = data.measurements.find(
      (m) =>
        new Date(m.loggedAt).toLocaleDateString(undefined, {
          month: "short",
          day: "numeric",
        }) === date,
    );
    if (measureEntry) {
      entry.chestCm = measureEntry.chestCm;
      entry.waistCm = measureEntry.waistCm;
      entry.armsCm = measureEntry.armsCm;
      entry.thighsCm = measureEntry.thighsCm;
      entry.shouldersCm = measureEntry.shouldersCm;
    }
    return entry;
  });

  const hasData = chartData.some((d) => Object.keys(d).length > 1);

  if (!hasData) {
    return (
      <div
        style={{
          width: "100%",
          height: 350,
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
        }}
      >
        <div className="text-center text-[#94a3b8]">
          <p>No body composition data yet</p>
          <p className="mt-1 text-sm">
            Log weight and measurements to see trends
          </p>
        </div>
      </div>
    );
  }

  return (
    <div style={{ width: "100%", height: 350 }}>
      <ResponsiveContainer width="100%" height="100%">
        <LineChart
          data={chartData}
          margin={{ top: 10, right: 10, left: 0, bottom: 0 }}
        >
          <CartesianGrid
            strokeDasharray="3 3"
            stroke="rgba(255,255,255,0.08)"
            vertical={false}
          />
          <XAxis
            dataKey="date"
            tick={{ fill: "#94a3b8", fontSize: 12 }}
            axisLine={false}
            tickLine={false}
            width={CHART_DEFAULTS.axisWidth}
          />
          <YAxis
            yAxisId="left"
            tick={{ fill: "#94a3b8", fontSize: 12 }}
            axisLine={false}
            tickLine={false}
            width={CHART_DEFAULTS.axisWidth}
            tickFormatter={(value) => value.toFixed(1)}
          />
          <YAxis
            yAxisId="right"
            orientation="right"
            tick={{ fill: "#94a3b8", fontSize: 12 }}
            axisLine={false}
            tickLine={false}
            width={CHART_DEFAULTS.axisWidth}
            tickFormatter={(value) => value.toFixed(0)}
            domain={["dataMin", "dataMax"]}
          />
          <Tooltip
            content={<GlassChartTooltip />}
            cursor={{ stroke: "#eeff00", strokeWidth: 1 }}
          />
          <Legend
            wrapperStyle={{ fontSize: 12, color: "#94a3b8" }}
            iconType="circle"
          />
          {SERIES_CONFIG.map((series) => (
            <Line
              key={series.key}
              type="monotone"
              yAxisId={series.yAxisId}
              dataKey={series.key}
              stroke={series.color}
              strokeWidth={CHART_DEFAULTS.lineWidth}
              dot={{ r: CHART_DEFAULTS.dotRadius, fill: series.color }}
              activeDot={{
                r: CHART_DEFAULTS.activeDotRadius,
                fill: series.color,
                stroke: "#0a0c10",
                strokeWidth: 2,
              }}
              connectNulls={true}
              name={series.name}
            />
          ))}
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}
