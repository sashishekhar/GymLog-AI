"use client";

import {
  RadialBarChart,
  RadialBar,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  Cell,
  Legend,
} from "recharts";
import { GlassChartTooltip } from "@/components/progress/chart-tooltip";
import {
  CHART_DEFAULTS,
  CHART_PALETTE,
} from "@/components/progress/chart-config";
import { GlassStat } from "@/components/ui/glass-stat";
import { Calendar, Flame, Award } from "lucide-react";

interface ConsistencyData {
  sessionsPerWeek: number;
  currentStreak: number;
  longestStreak: number;
  adherenceRate: number | null;
  weeklyActivity: Array<{ week: string; sessions: number; planned: number }>;
}

interface ConsistencyChartProps {
  data: ConsistencyData;
}

export function ConsistencyChart({ data }: ConsistencyChartProps) {
  const hasActivity =
    data.weeklyActivity.length > 0 &&
    data.weeklyActivity.some((w) => w.sessions > 0);

  return (
    <div style={{ width: "100%" }}>
      <div className="mb-6 grid gap-4 sm:grid-cols-3">
        <GlassStat
          label="SESSIONS / WEEK"
          value={data.sessionsPerWeek.toFixed(1)}
          icon={Calendar}
        />
        <GlassStat
          label="CURRENT STREAK"
          value={data.currentStreak}
          trend={data.currentStreak > 0 ? "up" : "down"}
          icon={Flame}
        />
        <GlassStat
          label="LONGEST STREAK"
          value={data.longestStreak}
          icon={Award}
        />
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <div className="glass-card p-5">
          <div className="mb-4 flex items-center justify-between">
            <h3 className="font-heading text-lg font-bold text-white">
              Adherence Rate
            </h3>
            {data.adherenceRate !== null && (
              <span className="text-2xl font-bold text-[#eeff00]">
                {data.adherenceRate}%
              </span>
            )}
          </div>
          {data.adherenceRate !== null ? (
            <div
              style={{
                width: "100%",
                height: 200,
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              <ResponsiveContainer width={160} height={160}>
                <RadialBarChart
                  cx="50%"
                  cy="50%"
                  innerRadius={60}
                  outerRadius={80}
                  data={[{ value: data.adherenceRate }]}
                >
                  <RadialBar
                    dataKey="value"
                    fill={CHART_PALETTE[0]}
                    background={false}
                    cornerRadius={80}
                  >
                    <Cell fill={CHART_PALETTE[0]} />
                  </RadialBar>
                </RadialBarChart>
              </ResponsiveContainer>
            </div>
          ) : (
            <div className="py-8 text-center text-[#94a3b8]">
              <p>No active routine set</p>
              <p className="mt-1 text-sm">
                Create a weekly routine to track adherence
              </p>
            </div>
          )}
        </div>

        <div className="glass-card p-5">
          <h3 className="font-heading mb-4 text-lg font-bold text-white">
            Weekly Sessions
          </h3>
          {hasActivity ? (
            <div style={{ width: "100%", height: 250 }}>
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={data.weeklyActivity.slice(-12)}
                  margin={{ top: 10, right: 10, left: 0, bottom: 0 }}
                >
                  <CartesianGrid
                    strokeDasharray="3 3"
                    stroke="rgba(255,255,255,0.08)"
                    vertical={false}
                  />
                  <XAxis
                    dataKey="week"
                    tick={{ fill: "#94a3b8", fontSize: 11 }}
                    axisLine={false}
                    tickLine={false}
                    width={CHART_DEFAULTS.axisWidth}
                    tickFormatter={(week) =>
                      week.replace("202", "").replace("-W", "W")
                    }
                  />
                  <YAxis
                    tick={{ fill: "#94a3b8", fontSize: 11 }}
                    axisLine={false}
                    tickLine={false}
                    width={CHART_DEFAULTS.axisWidth}
                    tickFormatter={(v) => (Number.isInteger(v) ? v : "")}
                    min={0}
                  />
                  <Tooltip
                    content={<GlassChartTooltip />}
                    cursor={{ stroke: "#eeff00", strokeWidth: 1 }}
                  />
                  <Legend
                    wrapperStyle={{ fontSize: 11, color: "#94a3b8" }}
                    iconType="circle"
                  />
                  <Bar
                    dataKey="sessions"
                    fill={CHART_PALETTE[0]}
                    radius={[4, 4, 0, 0]}
                    name="Completed"
                  />
                  <Bar
                    dataKey="planned"
                    fill="rgba(255,255,255,0.1)"
                    stroke="rgba(255,255,255,0.2)"
                    strokeWidth={1}
                    radius={[4, 4, 0, 0]}
                    name="Planned"
                  />
                </BarChart>
              </ResponsiveContainer>
            </div>
          ) : (
            <div className="py-8 text-center text-[#94a3b8]">
              <p>No workout data yet</p>
              <p className="mt-1 text-sm">
                Complete a workout session to see trends
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
