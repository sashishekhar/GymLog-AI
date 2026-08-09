"use client";

import React from "react";
import {
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
} from "recharts";
import { GlassChartTooltip } from "./chart-tooltip";

interface WeightChartEntry {
  loggedAt: string;
  weightKg: number | string | null;
}

interface WeightChartProps {
  data: WeightChartEntry[];
}

const WeightChart: React.FC<WeightChartProps> = ({ data }) => {
  const chartData = data.map((log) => ({
    date: new Date(log.loggedAt).toLocaleDateString("en-US", {
      month: "short",
      day: "numeric",
    }),
    weight: Number(log.weightKg ?? 0),
  }));

  return (
    <ResponsiveContainer width="100%" height={300}>
      <LineChart
        data={chartData}
        margin={{ top: 8, right: 8, left: 0, bottom: 0 }}
      >
        <CartesianGrid
          strokeDasharray="3 3"
          stroke="rgba(255,255,255,0.08)"
          vertical={false}
        />
        <XAxis
          dataKey="date"
          stroke="rgba(255,255,255,0.08)"
          tick={{ fill: "#94a3b8", fontSize: 12 }}
          tickLine={false}
          axisLine={false}
        />
        <YAxis
          stroke="rgba(255,255,255,0.08)"
          tick={{ fill: "#94a3b8", fontSize: 12 }}
          tickLine={false}
          axisLine={false}
          width={36}
        />
        <Tooltip
          content={<GlassChartTooltip />}
          cursor={{ stroke: "#eeff00", strokeWidth: 1 }}
        />
        <Line
          type="monotone"
          dataKey="weight"
          name="Weight (kg)"
          stroke="#eeff00"
          strokeWidth={2.5}
          dot={{ r: 3, fill: "#eeff00", strokeWidth: 0 }}
          activeDot={{
            r: 6,
            fill: "#eeff00",
            strokeWidth: 2,
            stroke: "#0a0c10",
          }}
        />
      </LineChart>
    </ResponsiveContainer>
  );
};

export default WeightChart;
