"use client";

import dynamic from "next/dynamic";
import type { UseQueryResult } from "@tanstack/react-query";
import { CalendarCheck } from "lucide-react";

import {
  AnalyticsSection,
  MiniStat,
  MiniStatGrid,
} from "@/components/analytics/analytics-section";
import { Skeleton } from "@/components/ui/skeleton";
import { fmt, plural } from "@/lib/analytics-format";
import { getConsistencyInsights } from "@/lib/analytics-insights";
import type { ConsistencyPayload } from "@/lib/analytics-types";

const ConsistencyChart = dynamic(
  () => import("../consistency-chart").then((m) => m.ConsistencyChart),
  { ssr: false, loading: () => <Skeleton className="h-56 rounded-2xl" /> },
);

export function ConsistencySection({
  query,
}: {
  query: UseQueryResult<ConsistencyPayload>;
}) {
  return (
    <AnalyticsSection
      id="consistency"
      title="Consistency"
      description="Workouts per week, compared with your routine's plan."
      icon={CalendarCheck}
      query={query}
      isEmpty={(d) => d.weeklyActivity.every((w) => w.sessions === 0)}
      empty={{
        message: "No completed workouts in this period yet.",
        href: "/routines",
        cta: "Plan your week",
      }}
      insights={getConsistencyInsights}
    >
      {(d) => (
        <>
          <MiniStatGrid>
            <MiniStat
              label="Workouts"
              value={d.completedSessions}
              hint={`${fmt(d.sessionsPerWeek)} per week`}
            />
            <MiniStat
              label="Current streak"
              value={plural(d.currentStreak, "week")}
              hint="weeks in a row with a workout"
            />
            <MiniStat
              label="Longest streak"
              value={plural(d.longestStreak, "week")}
              hint="in this range"
            />
            <MiniStat
              label="Adherence"
              value={d.adherenceRate !== null ? `${d.adherenceRate}%` : "—"}
              hint={
                d.plannedPerWeek === null
                  ? "No active routine"
                  : d.adherenceRate === null
                    ? "Shows after a full week"
                    : `of ${d.plannedPerWeek} planned / week`
              }
            />
          </MiniStatGrid>
          {d.adherenceRate !== null && (
            <div
              className="h-2 overflow-hidden rounded-full bg-white/5"
              role="meter"
              aria-label="Routine adherence"
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={d.adherenceRate}
            >
              <div
                className="h-full rounded-full bg-[#eeff00]"
                style={{ width: `${Math.min(100, d.adherenceRate)}%` }}
              />
            </div>
          )}
          <ConsistencyChart data={d} />
          {d.plannedPerWeek !== null && (
            <p className="-mt-2 text-xs text-[#94a3b8]">
              Dashed line: your plan of {d.plannedPerWeek} a week. Lime bars met
              it.
            </p>
          )}
        </>
      )}
    </AnalyticsSection>
  );
}
