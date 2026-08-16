"use client";

import {
  ComposedChart,
  Area,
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

interface NutritionData {
  daily: Array<{
    date: string;
    calories: number;
    protein: number;
    carbs: number;
    fat: number;
  }>;
  weekly: Array<{
    week: string;
    calories: number;
    protein: number;
    carbs: number;
    fat: number;
  }>;
}

interface NutritionChartProps {
  data: NutritionData;
  timeRange: string;
}

export function NutritionChart({ data, timeRange }: NutritionChartProps) {
  const useWeekly = timeRange !== "7d" && timeRange !== "30d";
  const rawChartData = useWeekly ? data.weekly : data.daily;

  // Normalize data to consistent format with 'date' key
  const chartData: Array<{
    date: string;
    calories: number;
    protein: number;
    carbs: number;
    fat: number;
  }> = rawChartData.map((d) => ({
    date: useWeekly
      ? (d as { week: string }).week
      : (d as { date: string }).date,
    calories: d.calories,
    protein: d.protein,
    carbs: d.carbs,
    fat: d.fat,
  }));

  const xKey = "date";

  if (chartData.length === 0) {
    return (
      <div
        style={{
          width: "100%",
          height: 300,
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
        }}
      >
        <div className="text-center text-[#94a3b8]">
          <p>No nutrition data yet</p>
          <p className="mt-1 text-sm">Log meals to see your macro trends</p>
        </div>
      </div>
    );
  }

  return (
    <div style={{ width: "100%", height: 300 }}>
      <ResponsiveContainer width="100%" height="100%">
        <ComposedChart
          data={chartData}
          margin={{ top: 10, right: 10, left: 0, bottom: 0 }}
        >
          <CartesianGrid
            strokeDasharray="3 3"
            stroke="rgba(255,255,255,0.08)"
            vertical={false}
          />
          <XAxis
            dataKey={xKey}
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
            tickFormatter={(value) =>
              value >= 1000 ? `${(value / 1000).toFixed(1)}k` : value.toString()
            }
          />
          <YAxis
            yAxisId="right"
            orientation="right"
            tick={{ fill: "#94a3b8", fontSize: 12 }}
            axisLine={false}
            tickLine={false}
            width={CHART_DEFAULTS.axisWidth}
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
          <Area
            yAxisId="left"
            type="monotone"
            dataKey="calories"
            stroke={CHART_PALETTE[0]}
            fill={CHART_PALETTE[0]}
            fillOpacity={0.15}
            strokeWidth={CHART_DEFAULTS.lineWidth}
            connectNulls={true}
            name="Calories"
          />
          <Line
            yAxisId="right"
            type="monotone"
            dataKey="protein"
            stroke={CHART_PALETTE[1]}
            strokeWidth={CHART_DEFAULTS.lineWidth}
            dot={false}
            activeDot={{
              r: CHART_DEFAULTS.activeDotRadius,
              fill: CHART_PALETTE[1],
              stroke: "#0a0c10",
              strokeWidth: 2,
            }}
            connectNulls={true}
            name="Protein (g)"
          />
          <Line
            yAxisId="right"
            type="monotone"
            dataKey="carbs"
            stroke={CHART_PALETTE[2]}
            strokeWidth={CHART_DEFAULTS.lineWidth}
            dot={false}
            activeDot={{
              r: CHART_DEFAULTS.activeDotRadius,
              fill: CHART_PALETTE[2],
              stroke: "#0a0c10",
              strokeWidth: 2,
            }}
            connectNulls={true}
            name="Carbs (g)"
          />
          <Line
            yAxisId="right"
            type="monotone"
            dataKey="fat"
            stroke={CHART_PALETTE[3]}
            strokeWidth={CHART_DEFAULTS.lineWidth}
            dot={false}
            activeDot={{
              r: CHART_DEFAULTS.activeDotRadius,
              fill: CHART_PALETTE[3],
              stroke: "#0a0c10",
              strokeWidth: 2,
            }}
            connectNulls={true}
            name="Fat (g)"
          />
        </ComposedChart>
      </ResponsiveContainer>
    </div>
  );
}
