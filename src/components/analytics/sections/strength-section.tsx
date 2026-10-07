"use client";

import { useState } from "react";
import dynamic from "next/dynamic";
import type { UseQueryResult } from "@tanstack/react-query";
import { Trophy, TrendingUp } from "lucide-react";

import {
  AnalyticsSection,
  MiniStat,
  MiniStatGrid,
} from "@/components/analytics/analytics-section";
import { GlassSelect } from "@/components/ui/glass-select";
import { Skeleton } from "@/components/ui/skeleton";
import { fmt, shortDate, signed } from "@/lib/analytics-format";
import {
  getExerciseTrend,
  getStrengthInsights,
  type TrendStatus,
} from "@/lib/analytics-insights";
import type { PrsPayload } from "@/lib/analytics-types";

const PRProgressionChart = dynamic(
  () => import("../pr-progression-chart").then((m) => m.PRProgressionChart),
  { ssr: false, loading: () => <Skeleton className="h-64 rounded-2xl" /> },
);

const TREND_LABEL: Record<TrendStatus, string> = {
  trending_up: "Trending up",
  plateaued: "Plateaued",
  regressing: "Trending down",
  insufficient_data: "Not enough data",
};

export function StrengthSection({
  query,
}: {
  query: UseQueryResult<PrsPayload>;
}) {
  const [selectedId, setSelectedId] = useState<string | null>(null);

  return (
    <AnalyticsSection
      id="strength"
      title="Strength progress"
      description="Estimated 1-rep max from your best set each session, plus new personal records."
      icon={TrendingUp}
      query={query}
      isEmpty={(d) => d.exercises.length === 0}
      empty={{
        message:
          "No weighted sets in this period. Log weight and reps on your sets to track strength.",
        href: "/workouts",
        cta: "Go to workouts",
      }}
      insights={getStrengthInsights}
      headerAction={(d) => {
        const current =
          d.exercises.find((e) => e.exerciseId === selectedId) ??
          d.exercises[0];
        return (
          <GlassSelect
            value={current.exerciseId}
            onChange={setSelectedId}
            options={d.exercises.map((e) => ({
              value: e.exerciseId,
              label: `${e.exercise} · ${e.sessions.length}×`,
            }))}
            className="w-full py-2.5 sm:w-60"
          />
        );
      }}
    >
      {(d) => {
        // Fall back to the most-trained lift if the selection left the range.
        const exercise =
          d.exercises.find((e) => e.exerciseId === selectedId) ??
          d.exercises[0];
        const trend = getExerciseTrend(exercise.sessions);
        const best = Math.max(...exercise.sessions.map((s) => s.estimated1RM));

        return (
          <>
            <MiniStatGrid>
              <MiniStat
                label="New PRs"
                value={d.totalPRs}
                hint={`${d.exercisesWithPRs} lifts`}
              />
              <MiniStat
                label="Best e1RM"
                value={`${fmt(best)} kg`}
                hint={exercise.exercise}
              />
              <MiniStat
                label="Trend"
                value={TREND_LABEL[trend.status]}
                hint={
                  trend.status === "insufficient_data"
                    ? "Needs 3+ sessions over 2+ weeks"
                    : `${signed(trend.deltaKg)} kg (${signed(trend.deltaPct)}%)`
                }
              />
              <MiniStat
                label="Sessions"
                value={exercise.sessions.length}
                hint="for this lift"
              />
            </MiniStatGrid>

            {exercise.sessions.length >= 2 ? (
              <PRProgressionChart exercise={exercise} />
            ) : (
              <p className="rounded-xl border border-dashed border-white/10 p-4 text-sm text-[#94a3b8]">
                Only one session of {exercise.exercise} in this period. Log it
                again to see a trend line.
              </p>
            )}

            {d.recentPRs.length > 0 && (
              <div>
                <h3 className="mb-2 text-xs font-semibold tracking-wider text-[#94a3b8] uppercase">
                  Recent personal records
                </h3>
                <p className="mb-2 text-xs text-[#94a3b8]">
                  Est. 1RM is the most you could likely lift once, worked out
                  from the set&apos;s weight × reps, so sets with different rep
                  counts can be compared.
                </p>
                <ul className="divide-y divide-white/5 rounded-xl border border-white/10 bg-white/5">
                  {d.recentPRs.slice(0, 5).map((pr) => (
                    <li
                      key={`${pr.exerciseId}-${pr.date}`}
                      className="flex items-center gap-3 px-4 py-3"
                    >
                      <Trophy
                        className="h-4 w-4 shrink-0 text-[#eeff00]"
                        aria-hidden
                      />
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-semibold text-white">
                          {pr.exercise}
                        </p>
                        <p className="text-xs text-[#94a3b8]">
                          {fmt(pr.weightKg)} kg × {pr.reps} ·{" "}
                          {shortDate(pr.date)}
                        </p>
                      </div>
                      <div className="shrink-0 text-right">
                        <p className="text-sm font-semibold text-white">
                          {fmt(pr.estimated1RM)} kg{" "}
                          <span className="text-xs font-normal text-[#94a3b8]">
                            est. 1RM
                          </span>
                        </p>
                        <p className="text-xs text-[#eeff00]">
                          {signed(pr.estimated1RM - pr.previousBest)} kg vs
                          previous best
                        </p>
                      </div>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </>
        );
      }}
    </AnalyticsSection>
  );
}
