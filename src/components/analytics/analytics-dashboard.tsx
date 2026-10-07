"use client";

import { useState } from "react";
import Link from "next/link";
import { motion } from "framer-motion";
import { CalendarCheck, Dumbbell, Flame, Sparkles, Trophy } from "lucide-react";

import { GlassStat } from "@/components/ui/glass-stat";
import { Skeleton } from "@/components/ui/skeleton";
import { InsightList } from "@/components/analytics/insight-list";
import { RangeTabs, rangeLabel } from "@/components/analytics/range-tabs";
import { useAnalytics } from "@/components/analytics/use-analytics";
import { StrengthSection } from "@/components/analytics/sections/strength-section";
import { VolumeSection } from "@/components/analytics/sections/volume-section";
import { ConsistencySection } from "@/components/analytics/sections/consistency-section";
import { MuscleBalanceSection } from "@/components/analytics/sections/muscle-balance-section";
import { BodySection } from "@/components/analytics/sections/body-section";
import { NutritionSection } from "@/components/analytics/sections/nutrition-section";
import { compact, fmt, plural } from "@/lib/analytics-format";
import { buildHighlights } from "@/lib/analytics-insights";
import type { TimeRangeValue } from "@/lib/analytics-types";

function StatValue({
  ready,
  children,
}: {
  ready: boolean;
  children: React.ReactNode;
}) {
  // Same pattern as the dashboard: only the number shimmers while loading.
  return ready ? <>{children}</> : <Skeleton className="mt-1 h-7 w-16" />;
}

export function AnalyticsDashboard() {
  const [range, setRange] = useState<TimeRangeValue>("30d");
  const q = useAnalytics(range);

  const latestWeight = q.body.data?.weight.at(-1)?.weightKg ?? null;

  // Highlights wait for the core sections so they don't reshuffle as each
  // endpoint lands; a failed endpoint simply contributes nothing.
  const coreSettled = [q.prs, q.volume, q.consistency].every(
    (x) => !x.isPending,
  );
  const highlights = coreSettled
    ? buildHighlights({
        prs: q.prs.data,
        volume: q.volume.data,
        consistency: q.consistency.data,
        muscleGroups: q.muscleGroups.data,
        nutrition: q.nutrition.data,
        bodyweightKg: latestWeight,
      })
    : null;

  return (
    <main className="min-h-dvh bg-[#0a0c10] pb-28">
      <div className="mx-auto max-w-6xl px-4 pt-8 sm:px-6 lg:px-8">
        {/* ── Header ── */}
        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          className="mb-8 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between"
        >
          <div className="flex flex-col gap-1.5">
            <h1 className="font-heading text-3xl font-bold tracking-tight text-white sm:text-4xl">
              Analytics
            </h1>
            <p className="text-sm text-[#94a3b8]">
              Strength, consistency, body and nutrition trends ·{" "}
              {rangeLabel(range)}
            </p>
          </div>
          <RangeTabs
            value={range}
            onChange={setRange}
            className="w-full sm:w-auto"
          />
        </motion.div>

        {/* ── KPI row ── */}
        <div className="mb-8 grid grid-cols-2 gap-4 lg:grid-cols-4">
          <GlassStat
            label="Workouts"
            icon={CalendarCheck}
            value={
              <StatValue ready={q.consistency.data !== undefined}>
                {q.consistency.data?.completedSessions}
              </StatValue>
            }
            hint={
              q.consistency.data &&
              `${fmt(q.consistency.data.sessionsPerWeek)} per week`
            }
          />
          <GlassStat
            label="Volume"
            icon={Dumbbell}
            value={
              <StatValue ready={q.volume.data !== undefined}>
                {q.volume.data && `${compact(q.volume.data.totalVolume)} kg`}
              </StatValue>
            }
            hint={q.volume.data && `${q.volume.data.totalSets} working sets`}
          />
          <GlassStat
            label="New PRs"
            icon={Trophy}
            value={
              <StatValue ready={q.prs.data !== undefined}>
                {q.prs.data?.totalPRs}
              </StatValue>
            }
            hint={q.prs.data && plural(q.prs.data.exercisesWithPRs, "lift")}
          />
          <GlassStat
            label="Streak"
            icon={Flame}
            value={
              <StatValue ready={q.consistency.data !== undefined}>
                {q.consistency.data &&
                  plural(q.consistency.data.currentStreak, "wk", "wks")}
              </StatValue>
            }
            hint={
              q.consistency.data &&
              `Best ${plural(q.consistency.data.longestStreak, "week")}`
            }
          />
        </div>

        {/* ── Highlights ── */}
        <section
          aria-labelledby="highlights-title"
          className="glass-card mb-8 p-5 sm:p-6"
        >
          <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
            <div>
              <p className="text-xs font-semibold tracking-wider text-[#eeff00] uppercase">
                Highlights
              </p>
              <h2
                id="highlights-title"
                className="font-heading mt-2 text-xl font-bold tracking-tight text-white"
              >
                What stands out
              </h2>
            </div>
            {/* The AI coach costs a model call per request, so it stays opt-in on
                the Coaching page instead of running on every analytics visit. */}
            <Link
              href="/coaching"
              className="inline-flex shrink-0 items-center gap-2 self-start rounded-xl border border-white/10 bg-white/5 px-4 py-2.5 text-sm font-semibold text-white transition hover:border-[#eeff00]/40 hover:text-[#eeff00]"
            >
              <Sparkles className="h-4 w-4" aria-hidden />
              Ask the AI coach
            </Link>
          </div>
          {highlights ? (
            <InsightList insights={highlights} />
          ) : (
            <div
              className="space-y-2"
              aria-busy="true"
              aria-label="Loading highlights"
            >
              <Skeleton className="h-11 rounded-xl" />
              <Skeleton className="h-11 rounded-xl" />
            </div>
          )}
        </section>

        {/* ── Sections ── */}
        <div className="space-y-6">
          <StrengthSection query={q.prs} />
          <VolumeSection query={q.volume} />
          <ConsistencySection query={q.consistency} />
          <MuscleBalanceSection query={q.muscleGroups} />
          <BodySection query={q.body} />
          <NutritionSection query={q.nutrition} bodyweightKg={latestWeight} />
        </div>
      </div>
    </main>
  );
}
