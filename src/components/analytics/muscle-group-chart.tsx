"use client";

import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  Legend,
  Cell,
} from "recharts";
import { GlassChartTooltip } from "@/components/progress/chart-tooltip";
import {
  CHART_DEFAULTS,
  CHART_PALETTE,
} from "@/components/progress/chart-config";

interface MuscleGroupData {
  muscleGroups: Array<{
    name: string;
    volume: number;
    percentage: number;
    color: string;
  }>;
}

interface MuscleGroupChartProps {
  data: MuscleGroupData;
}

export function MuscleGroupChart({ data }: MuscleGroupChartProps) {
  const chartHeight = Math.max(300, data.muscleGroups.length * 40 + 60);

  // Pre-compute colors to avoid TypeScript issues with fill function
  const chartData = data.muscleGroups.map((group, index) => ({
    ...group,
    fillColor: group.color || CHART_PALETTE[index % CHART_PALETTE.length],
  }));

  return (
    <div style={{ width: "100%", height: chartHeight }}>
      <ResponsiveContainer width="100%" height="100%">
        <BarChart
          data={chartData}
          layout="vertical"
          margin={{ top: 10, right: 10, left: 0, bottom: 0 }}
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
              value >= 1000 ? `${(value / 1000).toFixed(1)}k` : value.toString()
            }
          />
          <YAxis
            dataKey="name"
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
          <Legend
            wrapperStyle={{ fontSize: 12, color: "#94a3b8" }}
            iconType="circle"
          />
          <Bar
            dataKey="volume"
            fill="#eeff00" // Base color, will be overridden by Cell components
            radius={[0, 4, 4, 0]}
            name="Volume"
          >
            {chartData.map((group, index) => (
              <Cell key={index} fill={group.fillColor} />
            ))}
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
