"use client";

import React from "react";
import {
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  ResponsiveContainer,
} from "recharts";
import { GlassChartTooltip } from "./chart-tooltip";

interface BodyMeasurementChartEntry {
  loggedAt: string;
  chestCm: number | string | null;
  waistCm: number | string | null;
  armsCm: number | string | null;
  thighsCm: number | string | null;
  shouldersCm: number | string | null;
}

interface BodyMeasurementChartProps {
  data: BodyMeasurementChartEntry[];
}

const SERIES = [
  { key: "chest", name: "Chest", color: "#eeff00" },
  { key: "waist", name: "Waist", color: "#38bdf8" },
  { key: "arms", name: "Arms", color: "#f472b6" },
  { key: "thighs", name: "Thighs", color: "#a78bfa" },
  { key: "shoulders", name: "Shoulders", color: "#fb923c" },
] as const;

const BodyMeasurementChart: React.FC<BodyMeasurementChartProps> = ({
  data,
}) => {
  // Oldest → newest, left to right (the API lists newest first). A
  // measurement left blank is a gap, not a drop to 0 cm.
  const cm = (value: number | string | null) =>
    value === null || value === "" ? null : Number(value);
  const chartData = [...data]
    .sort(
      (a, b) => new Date(a.loggedAt).getTime() - new Date(b.loggedAt).getTime(),
    )
    .map((log) => ({
      date: new Date(log.loggedAt).toLocaleDateString("en-US", {
        month: "short",
        day: "numeric",
      }),
      chest: cm(log.chestCm),
      waist: cm(log.waistCm),
      arms: cm(log.armsCm),
      thighs: cm(log.thighsCm),
      shoulders: cm(log.shouldersCm),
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
        <Legend
          wrapperStyle={{ fontSize: 12, color: "#94a3b8" }}
          iconType="circle"
        />
        {SERIES.map((series) => (
          <Line
            key={series.key}
            type="monotone"
            dataKey={series.key}
            name={`${series.name} (cm)`}
            connectNulls
            stroke={series.color}
            strokeWidth={2.5}
            dot={{ r: 3, fill: series.color, strokeWidth: 0 }}
            activeDot={{
              r: 6,
              fill: series.color,
              strokeWidth: 2,
              stroke: "#0a0c10",
            }}
          />
        ))}
      </LineChart>
    </ResponsiveContainer>
  );
};

export default BodyMeasurementChart;
