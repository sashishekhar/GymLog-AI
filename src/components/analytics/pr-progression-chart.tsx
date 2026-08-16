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
  getSeriesColor,
} from "@/components/progress/chart-config";

interface PRData {
  timeline: Array<{
    date: string;
    exercise: string;
    exerciseId: string;
    weight: number;
    reps: number;
    volume: number;
    estimated1RM: number;
  }>;
}

interface PRProgressionChartProps {
  data: PRData;
  metric?: "volume" | "estimated1RM" | "weight";
}

export function PRProgressionChart({
  data,
  metric = "estimated1RM",
}: PRProgressionChartProps) {
  const exercises = Array.from(new Set(data.timeline.map((t) => t.exercise)));
  const exerciseData = exercises.map((exercise) => ({
    exercise,
    points: data.timeline
      .filter((t) => t.exercise === exercise)
      .map((t) => ({
        date: new Date(t.date).toLocaleDateString(undefined, {
          month: "short",
          day: "numeric",
        }),
        value: t[metric],
        rawDate: t.date,
        weight: t.weight,
        reps: t.reps,
        volume: t.volume,
        estimated1RM: t.estimated1RM,
      })),
  }));

  if (
    exerciseData.length === 0 ||
    exerciseData.every((e) => e.points.length === 0)
  ) {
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
          <p>No PR data yet</p>
          <p className="mt-1 text-sm">
            Complete workouts with sets to see your progression
          </p>
        </div>
      </div>
    );
  }

  const allDates = Array.from(
    new Set(
      data.timeline.map((t) =>
        new Date(t.date).toLocaleDateString(undefined, {
          month: "short",
          day: "numeric",
        }),
      ),
    ),
  ).sort((a, b) => new Date(a).getTime() - new Date(b).getTime());

  return (
    <div style={{ width: "100%", height: 350 }}>
      <ResponsiveContainer width="100%" height="100%">
        <LineChart
          data={allDates.map((date) => {
            const entry: Record<string, number | string | null> = { date };
            exerciseData.forEach((ex) => {
              const point = ex.points.find((p) => p.date === date);
              entry[ex.exercise] = point ? point.value : null;
              entry[`${ex.exercise}_weight`] = point ? point.weight : null;
              entry[`${ex.exercise}_reps`] = point ? point.reps : null;
              entry[`${ex.exercise}_volume`] = point ? point.volume : null;
              entry[`${ex.exercise}_est1RM`] = point
                ? point.estimated1RM
                : null;
            });
            return entry;
          })}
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
            tick={{ fill: "#94a3b8", fontSize: 12 }}
            axisLine={false}
            tickLine={false}
            width={CHART_DEFAULTS.axisWidth}
            tickFormatter={(value) =>
              value >= 1000 ? `${(value / 1000).toFixed(1)}k` : value.toString()
            }
          />
          <Tooltip
            content={<GlassChartTooltip />}
            cursor={{ stroke: "#eeff00", strokeWidth: 1 }}
          />
          <Legend
            wrapperStyle={{ fontSize: 12, color: "#94a3b8" }}
            iconType="circle"
          />
          {exerciseData.map((ex, i) => (
            <Line
              key={ex.exercise}
              type="monotone"
              dataKey={ex.exercise}
              stroke={getSeriesColor(i)}
              strokeWidth={CHART_DEFAULTS.lineWidth}
              dot={{ r: CHART_DEFAULTS.dotRadius, fill: getSeriesColor(i) }}
              activeDot={{
                r: CHART_DEFAULTS.activeDotRadius,
                fill: getSeriesColor(i),
                stroke: "#0a0c10",
                strokeWidth: 2,
              }}
              connectNulls={true}
              name={ex.exercise}
            />
          ))}
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}
