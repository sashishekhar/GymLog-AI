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

import {
  CHART_DEFAULTS,
  CHART_PALETTE,
} from "@/components/progress/chart-config";
import { fmt } from "@/lib/analytics-format";
import type {
  ExerciseProgress,
  ExerciseSessionBest,
} from "@/lib/analytics-types";

interface Point extends ExerciseSessionBest {
  t: number;
}

function SetTooltip({
  active,
  payload,
}: {
  active?: boolean;
  payload?: Array<{ payload: Point }>;
}) {
  if (!active || !payload?.length) return null;
  const p = payload[0].payload;
  return (
    <div className="rounded-xl border border-white/12 bg-[#131921]/95 px-3 py-2 shadow-2xl backdrop-blur-md">
      <p className="text-xs font-semibold text-white">
        {new Date(p.t).toLocaleDateString("en-US", {
          weekday: "short",
          month: "short",
          day: "numeric",
        })}
      </p>
      <p className="mt-1 text-xs text-[#94a3b8]">
        Best set{" "}
        <span className="font-semibold text-white">
          {fmt(p.weightKg)} kg × {p.reps}
        </span>
      </p>
      <p className="text-xs text-[#94a3b8]">
        Est. 1RM{" "}
        <span className="font-semibold text-[#eeff00]">
          {fmt(p.estimated1RM)} kg
        </span>
      </p>
    </div>
  );
}

/**
 * One lift at a time: the best set of each session as an estimated 1RM.
 * The old chart drew every exercise at once on a date axis built from a
 * single PR per exercise, so most points had no x position at all.
 * Time is a real numeric axis here, so uneven gaps between sessions show
 * as gaps.
 */
export function PRProgressionChart({
  exercise,
}: {
  exercise: ExerciseProgress;
}) {
  const points: Point[] = exercise.sessions.map((s) => ({
    ...s,
    t: new Date(s.date).getTime(),
  }));

  return (
    <div className="h-64 w-full">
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
            dataKey="t"
            type="number"
            scale="time"
            domain={["dataMin", "dataMax"]}
            tickFormatter={(t: number) =>
              new Date(t).toLocaleDateString("en-US", {
                month: "short",
                day: "numeric",
              })
            }
            tick={{ fill: CHART_DEFAULTS.tickColor, fontSize: 11 }}
            axisLine={false}
            tickLine={false}
            minTickGap={24}
            padding={{ left: 12, right: 12 }}
          />
          <YAxis
            dataKey="estimated1RM"
            // "auto" bounds snap to round, evenly spaced ticks around the
            // data (fixed ±% bounds gave uneven ones like 33, 35, 37, 39, 40).
            domain={["auto", "auto"]}
            tickFormatter={(v: number) => `${Math.round(v)}`}
            tick={{ fill: CHART_DEFAULTS.tickColor, fontSize: 11 }}
            axisLine={false}
            tickLine={false}
            width={CHART_DEFAULTS.axisWidth}
            allowDecimals={false}
          />
          <Tooltip
            content={<SetTooltip />}
            cursor={{
              stroke: CHART_PALETTE[0],
              strokeWidth: 1,
              strokeOpacity: 0.4,
            }}
          />
          <Line
            type="monotone"
            dataKey="estimated1RM"
            name="Est. 1RM"
            stroke={CHART_PALETTE[0]}
            strokeWidth={CHART_DEFAULTS.lineWidth}
            dot={{
              r: CHART_DEFAULTS.dotRadius,
              fill: CHART_PALETTE[0],
              strokeWidth: 0,
            }}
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
