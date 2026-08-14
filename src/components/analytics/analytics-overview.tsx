"use client";

import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { motion } from "framer-motion";
import { BarChart3, Dumbbell, TrendingUp, Weight } from "lucide-react";

import { GlassCard } from "@/components/ui/glass-card";
import { GlassStat } from "@/components/ui/glass-stat";
import { Skeleton } from "@/components/ui/skeleton";
import { api } from "@/lib/api";
import { queryKeys } from "@/lib/query-keys";

interface AnalyticsSummary {
  completedSessions: number;
  totalVolume: number;
  weeklyTrend: Array<{ label: string; volume: number }>;
  monthlyTrend: Array<{ label: string; volume: number }>;
  topExercises: Array<{ exercise: string; count: number }>;
  latestWeight: { weightKg: number | string | null } | null;
  latestMeasurement: { chestCm: number | string | null } | null;
}

export function AnalyticsOverview() {
  // Uses the shared queryKeys.analytics key, which finishing a workout
  // (refreshSessions), logging weight (WeightLog) and logging measurements
  // (BodyMeasurementLog) all invalidate — otherwise the stats here could stay
  // stale up to the 60s staleTime while the dashboard on the same data is
  // fresh.
  const { data, isLoading } = useQuery<AnalyticsSummary>({
    queryKey: queryKeys.analytics,
    queryFn: () => api.get<AnalyticsSummary>("/api/analytics/overview"),
  });

  return (
    <main className="min-h-dvh bg-[#0a0c10] pb-28">
      <div className="mx-auto max-w-6xl px-4 pt-8 sm:px-6 lg:px-8">
        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          className="mb-8"
        >
          <h1 className="font-heading text-3xl font-bold tracking-tight text-white sm:text-4xl">
            Analytics
          </h1>
          <p className="mt-1 text-sm text-[#94a3b8]">
            Review your training volume and the exercises you&apos;ve been using
            most often.
          </p>
        </motion.div>

        <div className="mb-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <GlassStat
            hover={false}
            label="COMPLETED SESSIONS"
            value={data?.completedSessions ?? 0}
            icon={Dumbbell}
          />
          <GlassStat
            hover={false}
            label="TOTAL VOLUME"
            value={
              data ? `${Math.round(data.totalVolume).toLocaleString()}` : "0"
            }
            icon={TrendingUp}
          />
          <GlassStat
            hover={false}
            label="LATEST WEIGHT"
            value={
              data?.latestWeight
                ? `${Number(data.latestWeight.weightKg ?? 0).toFixed(1)} kg`
                : "—"
            }
            icon={Weight}
          />
          <GlassStat
            hover={false}
            label="LATEST CHEST"
            value={
              data?.latestMeasurement
                ? `${Number(data.latestMeasurement.chestCm ?? 0).toFixed(0)} cm`
                : "—"
            }
            icon={BarChart3}
          />
        </div>

        <div className="mb-8 grid gap-6 xl:grid-cols-[1.2fr_0.8fr]">
          <GlassCard hover={false} className="p-5">
            <div className="flex items-center justify-between gap-3">
              <div>
                <h3 className="font-heading text-lg font-bold text-white">
                  Weekly volume
                </h3>
                <p className="mt-0.5 text-sm text-[#94a3b8]">
                  Estimated volume over the last 7 days.
                </p>
              </div>
              <Link
                href="/progress"
                className="text-sm font-semibold text-[#eeff00] hover:opacity-80"
              >
                View progress →
              </Link>
            </div>
            <div className="mt-4 space-y-2">
              {isLoading ? (
                Array.from({ length: 5 }).map((_, i) => (
                  <Skeleton key={i} className="h-11 w-full" />
                ))
              ) : data?.weeklyTrend.some((p) => p.volume > 0) ? (
                data.weeklyTrend.map((point) => (
                  <div
                    key={point.label}
                    className="flex items-center justify-between rounded-2xl border border-white/10 bg-white/5 px-4 py-3"
                  >
                    <p className="font-semibold text-white">{point.label}</p>
                    <p className="text-sm text-[#94a3b8]">
                      {Math.round(point.volume).toLocaleString()} kg·reps
                    </p>
                  </div>
                ))
              ) : (
                <EmptyState message="No weekly volume yet. Log a completed workout with sets to populate this view." />
              )}
            </div>
          </GlassCard>

          <GlassCard hover={false} className="p-5">
            <div>
              <h3 className="font-heading text-lg font-bold text-white">
                Top exercises
              </h3>
              <p className="mt-0.5 text-sm text-[#94a3b8]">
                Movements logged most often.
              </p>
            </div>
            <div className="mt-4 space-y-2">
              {isLoading ? (
                Array.from({ length: 3 }).map((_, i) => (
                  <Skeleton key={i} className="h-11 w-full" />
                ))
              ) : data?.topExercises.length ? (
                data.topExercises.map((ex) => (
                  <div
                    key={ex.exercise}
                    className="flex items-center justify-between rounded-2xl border border-white/10 bg-white/5 px-4 py-3"
                  >
                    <p className="font-semibold text-white">{ex.exercise}</p>
                    <span className="rounded-full border border-[#eeff00]/20 bg-[#eeff00]/10 px-3 py-0.5 text-[10px] font-bold tracking-wider text-[#eeff00] uppercase">
                      {ex.count} sessions
                    </span>
                  </div>
                ))
              ) : (
                <EmptyState message="No exercise data yet." />
              )}
            </div>
          </GlassCard>
        </div>

        <GlassCard hover={false} className="p-5">
          <div>
            <h3 className="font-heading text-lg font-bold text-white">
              Monthly trend
            </h3>
            <p className="mt-0.5 text-sm text-[#94a3b8]">
              How your training volume changes month to month.
            </p>
          </div>
          <div className="mt-4 space-y-2">
            {isLoading ? (
              Array.from({ length: 4 }).map((_, i) => (
                <Skeleton key={i} className="h-11 w-full" />
              ))
            ) : data?.monthlyTrend.some((p) => p.volume > 0) ? (
              data.monthlyTrend.map((point) => (
                <div
                  key={point.label}
                  className="flex items-center justify-between rounded-2xl border border-white/10 bg-white/5 px-4 py-3"
                >
                  <p className="font-semibold text-white">{point.label}</p>
                  <p className="text-sm text-[#94a3b8]">
                    {Math.round(point.volume).toLocaleString()} kg·reps
                  </p>
                </div>
              ))
            ) : (
              <EmptyState message="No monthly volume yet. Complete a workout session with sets to populate this section." />
            )}
          </div>
        </GlassCard>
      </div>
    </main>
  );
}

function EmptyState({ message }: { message: string }) {
  return (
    <div className="rounded-2xl border border-dashed border-white/10 p-6 text-center text-sm text-[#94a3b8]">
      {message}
    </div>
  );
}
