"use client";

import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ReferenceLine,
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
import { bucketLabel, bucketTitle } from "@/lib/analytics-format";
import type { ConsistencyPayload } from "@/lib/analytics-types";

/** Workouts per week, with the routine's weekly plan as a dashed target line.
 *  Weeks that met the plan are lime; weeks under it are muted. */
export function ConsistencyChart({ data }: { data: ConsistencyPayload }) {
  const planned = data.plannedPerWeek;
  const maxSessions = Math.max(
    planned ?? 0,
    ...data.weeklyActivity.map((w) => w.sessions),
  );

  return (
    <div className="h-56 w-full">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart
          data={data.weeklyActivity}
          margin={{ top: 8, right: 4, left: 0, bottom: 0 }}
        >
          <CartesianGrid
            strokeDasharray="3 3"
            stroke={CHART_DEFAULTS.gridStroke}
            vertical={false}
          />
          <XAxis
            dataKey="week"
            tickFormatter={(week: string) => bucketLabel(week, "week")}
            tick={{ fill: CHART_DEFAULTS.tickColor, fontSize: 11 }}
            axisLine={false}
            tickLine={false}
            minTickGap={12}
          />
          <YAxis
            domain={[0, Math.max(1, maxSessions)]}
            allowDecimals={false}
            tick={{ fill: CHART_DEFAULTS.tickColor, fontSize: 11 }}
            axisLine={false}
            tickLine={false}
            width={28}
          />
          <Tooltip
            cursor={{ fill: "rgba(255,255,255,0.04)" }}
            content={
              <GlassChartTooltip
                formatLabel={(week) => {
                  const current = data.weeklyActivity.find(
                    (w) => w.week === week,
                  )?.isCurrent;
                  return (
                    bucketTitle(String(week), "week") +
                    (current ? " (this week)" : "")
                  );
                }}
                formatValue={(v) =>
                  planned
                    ? `${v} of ${planned} planned`
                    : `${v} workout${v === 1 ? "" : "s"}`
                }
              />
            }
          />
          {planned && (
            <ReferenceLine
              y={planned}
              stroke="rgba(255,255,255,0.35)"
              strokeDasharray="4 4"
              ifOverflow="extendDomain"
            />
          )}
          <Bar
            dataKey="sessions"
            name="Workouts"
            radius={[6, 6, 0, 0]}
            maxBarSize={36}
          >
            {data.weeklyActivity.map((w) => {
              const met = planned ? w.sessions >= planned : w.sessions > 0;
              return (
                <Cell
                  key={w.week}
                  fill={met ? CHART_PALETTE[0] : "#94a3b8"}
                  fillOpacity={w.isCurrent ? 0.4 : met ? 0.9 : 0.45}
                />
              );
            })}
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
