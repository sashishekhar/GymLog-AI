"use client";

import { useState, useCallback } from "react";
import { useQuery } from "@tanstack/react-query";
import Link from "next/link";
import { Skeleton } from "@/components/ui/skeleton";
import { LoadingDots } from "@/components/ui/loading-dots";
import { toLocalDateKey, tzOffset } from "@/lib/utils";

/* -------------------------------------------------------------------------- */
/*  Types                                                                     */
/* -------------------------------------------------------------------------- */

interface WeeklyAnalysis {
  summary: string;
  strengths: string[];
  weaknesses: string[];
  recommendations: string[];
  consistencyScore: number;
  volumeTrend: "increasing" | "decreasing" | "stable";
  intensityAssessment: string;
}

interface OverloadExercise {
  exerciseName: string;
  currentMaxWeight: number;
  currentReps: number;
  suggestedNextWeight: number;
  suggestedReps: number;
  overloadType: "weight_increase" | "rep_increase" | "maintain" | "deload";
  reasoning: string;
}

interface ProgressiveOverloadData {
  exercises: OverloadExercise[];
  generalAdvice: string;
}

interface Plateau {
  exerciseName: string;
  stalledSince: string;
  currentWeight: number;
  stalledReps: number;
  weeksStalled: number;
  likelyCause: string;
  suggestion: string;
}

interface PlateausData {
  plateaus: Plateau[];
  summary: string;
}

interface DeloadData {
  recommendDeload: boolean;
  confidence: "high" | "medium" | "low";
  reasoning: string;
  deloadProtocol: string;
  alternativeAdvice: string;
}

interface SuggestedExercise {
  exerciseId: string;
  exerciseName: string;
  suggestedWeight: number;
  suggestedReps: number;
  suggestedSets: number;
  order: number;
  reasoning: string;
}

interface NextWorkoutData {
  sessionName: string;
  exercises: SuggestedExercise[];
  warmupSuggestion: string;
  focusArea: string;
}

interface MonthlySummaryData {
  month: string;
  title: string;
  overallAssessment: string;
  workoutStats: {
    totalSessions: number;
    totalVolume: number;
    avgVolumePerSession: number;
    mostTrainedMuscleGroup: string;
    consistencyScore: number;
  };
  nutritionStats: {
    avgDailyCalories: number;
    avgProteinG: number;
    avgCarbsG: number;
    avgFatG: number;
    assessment: string;
  };
  bodyChanges: {
    weightChange: number;
    measurementChanges: string;
    assessment: string;
  };
  prsSet: number;
  achievements: string[];
  recommendations: string[];
  nextMonthFocus: string;
}

/* -------------------------------------------------------------------------- */
/*  Generic fetcher                                                           */
/* -------------------------------------------------------------------------- */

async function fetchJson<T>(url: string): Promise<T> {
  const response = await fetch(url);
  if (!response.ok) throw new Error("Request failed");
  return response.json() as Promise<T>;
}

/* -------------------------------------------------------------------------- */
/*  Feature card hook factory                                                 */
/* -------------------------------------------------------------------------- */

function useCoachQuery<T>(key: string, url: string) {
  const [enabled, setEnabled] = useState(false);

  const query = useQuery<{ data: T; error?: string }>({
    queryKey: ["ai", "coach", key],
    queryFn: () => fetchJson<{ data: T; error?: string }>(url),
    enabled,
    staleTime: 5 * 60 * 1000,
  });

  const trigger = useCallback(() => {
    if (!enabled) setEnabled(true);
    else query.refetch();
  }, [enabled, query]);

  const isLoading = query.isLoading || (enabled && query.isFetching);

  return { ...query, isLoading, enabled, trigger };
}

/* -------------------------------------------------------------------------- */
/*  Badge helpers                                                             */
/* -------------------------------------------------------------------------- */

function overloadBadge(type: OverloadExercise["overloadType"]) {
  switch (type) {
    case "weight_increase":
      return {
        label: "Increase weight",
        classes: "border-emerald-500/30 bg-emerald-500/10 text-emerald-400",
      };
    case "rep_increase":
      return {
        label: "Increase reps",
        classes: "border-blue-500/30 bg-blue-500/10 text-blue-400",
      };
    case "maintain":
      return {
        label: "Maintain",
        classes: "border-amber-500/30 bg-amber-500/10 text-amber-400",
      };
    case "deload":
      return {
        label: "Deload",
        classes: "border-red-500/30 bg-red-500/10 text-red-400",
      };
  }
}

function confidenceBadge(c: DeloadData["confidence"]) {
  switch (c) {
    case "high":
      return {
        label: "High",
        classes: "border-emerald-500/30 bg-emerald-500/10 text-emerald-400",
      };
    case "medium":
      return {
        label: "Medium",
        classes: "border-amber-500/30 bg-amber-500/10 text-amber-400",
      };
    case "low":
      return {
        label: "Low",
        classes: "border-gray-500/30 bg-gray-500/10 text-gray-400",
      };
  }
}

/* -------------------------------------------------------------------------- */
/*  Feature card component                                                    */
/* -------------------------------------------------------------------------- */

function CoachCard({
  title,
  description,
  buttonLabel,
  isLoading,
  enabled,
  onTrigger,
  children,
}: {
  title: string;
  description: string;
  buttonLabel: string;
  isLoading: boolean;
  enabled: boolean;
  onTrigger: () => void;
  children: React.ReactNode;
}) {
  return (
    <section className="glass-card p-5 sm:p-6">
      <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0">
          <h2 className="font-heading text-xl font-bold tracking-tight text-white">
            {title}
          </h2>
          <p className="mt-1 text-sm text-[#94a3b8]">{description}</p>
        </div>
        <button
          type="button"
          onClick={onTrigger}
          disabled={isLoading}
          aria-busy={isLoading}
          aria-label={enabled ? "Refresh" : buttonLabel}
          className="glass-button-lime inline-flex shrink-0 cursor-pointer items-center justify-center gap-2 self-start px-5 py-2.5 text-sm disabled:cursor-not-allowed disabled:opacity-60"
        >
          {isLoading ? <LoadingDots /> : enabled ? "Refresh" : buttonLabel}
        </button>
      </div>
      <div className="space-y-3">{children}</div>
    </section>
  );
}

function IdleState({ label }: { label: string }) {
  return (
    <div className="rounded-xl border border-dashed border-white/10 p-4 text-sm text-[#94a3b8]">
      Tap <strong>{label}</strong> to generate insights.
    </div>
  );
}

function LoadingState() {
  return (
    <div className="space-y-2.5 rounded-xl border border-white/10 bg-white/5 p-4">
      <Skeleton className="h-3.5 w-3/4" />
      <Skeleton className="h-3.5 w-full" />
      <Skeleton className="h-3.5 w-5/6" />
      <Skeleton className="h-3.5 w-2/3" />
    </div>
  );
}

function ErrorState() {
  return (
    <div className="rounded-xl border border-red-500/30 bg-red-500/10 p-4 text-sm text-red-400">
      Failed to load. Please try again.
    </div>
  );
}

function FallbackState({ message }: { message: string }) {
  return (
    <div className="rounded-xl border border-white/10 bg-white/5 p-4 text-sm text-[#94a3b8]">
      {message}
    </div>
  );
}

function cardForQuery<T>(
  q: ReturnType<typeof useCoachQuery<T>>,
  title: string,
  description: string,
  buttonLabel: string,
  View: (props: { data: T }) => React.ReactNode,
) {
  return (
    <CoachCard
      title={title}
      description={description}
      buttonLabel={buttonLabel}
      isLoading={q.isLoading}
      enabled={q.enabled}
      onTrigger={q.trigger}
    >
      {!q.enabled && !q.isLoading ? (
        <IdleState label={buttonLabel} />
      ) : q.isLoading ? (
        <LoadingState />
      ) : q.error ? (
        <ErrorState />
      ) : q.data?.error ? (
        <FallbackState message="Analysis unavailable. Complete more workouts to get insights." />
      ) : q.data ? (
        <View data={q.data.data} />
      ) : null}
    </CoachCard>
  );
}

/* -------------------------------------------------------------------------- */
/*  Main component                                                            */
/* -------------------------------------------------------------------------- */

export function CoachingDashboard() {
  const weekly = useCoachQuery<WeeklyAnalysis>(
    "weekly-analysis",
    `/api/ai/coach/weekly-analysis?days=7&tz=${tzOffset()}`,
  );
  const overload = useCoachQuery<ProgressiveOverloadData>(
    "progressive-overload",
    "/api/ai/coach/progressive-overload",
  );
  const plateaus = useCoachQuery<PlateausData>(
    "plateaus",
    "/api/ai/coach/plateaus",
  );
  const deload = useCoachQuery<DeloadData>("deload", "/api/ai/coach/deload");
  const nextWorkout = useCoachQuery<NextWorkoutData>(
    "next-workout",
    "/api/ai/coach/next-workout",
  );
  const monthlySummary = useCoachQuery<MonthlySummaryData>(
    "monthly-summary",
    // The user's month, not UTC's: toISOString() asked for last month
    // between midnight and 05:30 on the 1st in India.
    `/api/ai/coach/monthly-summary?month=${toLocalDateKey(new Date()).slice(0, 7)}&tz=${tzOffset()}`,
  );

  return (
    <main className="min-h-dvh bg-[#0a0c10] pb-28">
      <div className="mx-auto flex max-w-6xl flex-col gap-4 px-4 py-8 sm:px-6 lg:px-8">
        <div className="mb-4 flex flex-col gap-3">
          <Link
            href="/dashboard"
            className="text-sm font-semibold text-[#EEFF00] transition hover:opacity-80"
          >
            ← Back to dashboard
          </Link>
          <h1 className="font-heading text-3xl font-bold tracking-tight text-white sm:text-4xl">
            AI coaching
          </h1>
          <p className="max-w-2xl text-sm leading-7 text-[#94a3b8]">
            Get intelligent insights about your training. Select an analysis
            below — each one examines your workout history and returns
            personalised coaching advice powered by AI.
          </p>
        </div>

        {/* Stat cards */}
        <div className="mb-4 grid grid-cols-2 gap-3 sm:gap-4 md:grid-cols-3 xl:grid-cols-6">
          <StatCard
            label="Weekly analysis"
            value={
              weekly.enabled && weekly.data
                ? `${weekly.data.data.consistencyScore}%`
                : "—"
            }
            hint="Consistency score"
          />
          <StatCard
            label="Overload"
            value={
              overload.enabled && overload.data
                ? `${overload.data.data.exercises.length}`
                : "—"
            }
            hint="Exercises analysed"
          />
          <StatCard
            label="Plateaus"
            value={
              plateaus.enabled && plateaus.data
                ? `${plateaus.data.data.plateaus.length}`
                : "—"
            }
            hint="Plateaus found"
          />
          <StatCard
            label="Deload"
            value={
              deload.enabled && deload.data
                ? deload.data.data.recommendDeload
                  ? "Yes"
                  : "No"
                : "—"
            }
            hint="Deload recommended?"
          />
          <StatCard
            label="Next workout"
            value={
              nextWorkout.enabled && nextWorkout.data
                ? `${nextWorkout.data.data.exercises.length}`
                : "—"
            }
            hint="Exercises suggested"
          />
          <StatCard
            label="Monthly"
            value={
              monthlySummary.enabled && monthlySummary.data
                ? `${monthlySummary.data.data.workoutStats.totalSessions}`
                : "—"
            }
            hint="Sessions this month"
          />
        </div>

        {/* Cards */}
        {cardForQuery(
          weekly,
          "Weekly workout analysis",
          "Examine your training over the last 7 days — volume, consistency, intensity, and actionable feedback.",
          "Analyse week",
          WeeklyAnalysisView,
        )}
        {cardForQuery(
          overload,
          "Progressive overload suggestions",
          "For each exercise you've been doing regularly, get a recommended next weight and rep target.",
          "Analyse overload",
          ProgressiveOverloadView,
        )}
        {cardForQuery(
          plateaus,
          "Plateau detection",
          "Identify exercises where your progress has stalled and get advice on how to break through.",
          "Detect plateaus",
          PlateausView,
        )}
        {cardForQuery(
          deload,
          "Deload recommendation",
          "Check if your training load warrants a deload week based on accumulated volume, frequency, and RPE trends.",
          "Check deload",
          DeloadView,
        )}
        {cardForQuery(
          nextWorkout,
          "Next workout suggestion",
          "Get an AI-suggested workout based on your recent training history and available exercises.",
          "Suggest workout",
          NextWorkoutView,
        )}
        {cardForQuery(
          monthlySummary,
          "Monthly progress summary",
          "A comprehensive monthly report covering workouts, nutrition, body changes, and achievements.",
          "Generate summary",
          MonthlySummaryView,
        )}

        {/* Back link */}
      </div>
    </main>
  );
}

function StatCard({
  label,
  value,
  hint,
}: {
  label: string;
  value: string;
  hint: string;
}) {
  return (
    <div className="glass-card p-4 sm:p-5">
      <p className="text-xs font-semibold tracking-wider text-[#EEFF00] uppercase">
        {label}
      </p>
      <p className="font-heading mt-2 text-2xl font-bold text-white">{value}</p>
      <p className="mt-1 text-sm text-[#94a3b8]">{hint}</p>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/*  Sub-views                                                                 */
/* -------------------------------------------------------------------------- */

function WeeklyAnalysisView({ data }: { data: WeeklyAnalysis }) {
  return (
    <div className="space-y-4">
      <div className="rounded-xl border border-white/10 bg-white/5 p-4">
        <p className="text-sm leading-relaxed text-white">{data.summary}</p>
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        {data.strengths.length > 0 && (
          <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-4">
            <p className="mb-2 text-sm font-semibold text-emerald-400">
              Strengths
            </p>
            <ul className="space-y-1">
              {data.strengths.map((s, i) => (
                <li key={i} className="pl-3 -indent-3 text-sm text-emerald-300">
                  • {s}
                </li>
              ))}
            </ul>
          </div>
        )}
        {data.weaknesses.length > 0 && (
          <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-4">
            <p className="mb-2 text-sm font-semibold text-amber-400">
              Areas to improve
            </p>
            <ul className="space-y-1">
              {data.weaknesses.map((w, i) => (
                <li key={i} className="pl-3 -indent-3 text-sm text-amber-300">
                  • {w}
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>
      <div className="grid gap-4 sm:grid-cols-3">
        <div className="rounded-xl border border-white/10 bg-white/5 p-3">
          <p className="text-xs text-[#94a3b8]">Consistency</p>
          <p className="mt-1 text-lg font-semibold">{data.consistencyScore}%</p>
        </div>
        <div className="rounded-xl border border-white/10 bg-white/5 p-3">
          <p className="text-xs text-[#94a3b8]">Volume trend</p>
          <p className="mt-1 text-lg font-semibold capitalize">
            {data.volumeTrend}
          </p>
        </div>
        <div className="rounded-xl border border-white/10 bg-white/5 p-3">
          <p className="text-xs text-[#94a3b8]">Intensity</p>
          <p className="mt-1 text-sm leading-snug font-semibold">
            {data.intensityAssessment}
          </p>
        </div>
      </div>
      {data.recommendations.length > 0 && (
        <div className="rounded-xl border border-blue-500/30 bg-blue-500/10 p-4">
          <p className="mb-2 text-sm font-semibold text-blue-400">
            Recommendations
          </p>
          <ul className="space-y-1">
            {data.recommendations.map((r, i) => (
              <li key={i} className="pl-3 -indent-3 text-sm text-blue-300">
                • {r}
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}

function ProgressiveOverloadView({ data }: { data: ProgressiveOverloadData }) {
  return data.exercises.length === 0 ? (
    <FallbackState message={data.generalAdvice} />
  ) : (
    <div className="space-y-3">
      {data.exercises.map((ex, i) => {
        const badge = overloadBadge(ex.overloadType);
        return (
          <div
            key={i}
            className="rounded-xl border border-white/10 bg-white/5 p-4"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="font-semibold">{ex.exerciseName}</p>
                <p className="mt-1 text-sm text-[#94a3b8]">
                  Current: {ex.currentMaxWeight} kg × {ex.currentReps} reps
                </p>
                <p className="text-sm text-[#94a3b8]">
                  Suggested:{" "}
                  <span className="font-medium text-white">
                    {ex.suggestedNextWeight} kg
                  </span>{" "}
                  ×{" "}
                  <span className="font-medium text-white">
                    {ex.suggestedReps} reps
                  </span>
                </p>
                <p className="mt-1 text-xs text-[#94a3b8]">{ex.reasoning}</p>
              </div>
              <span
                className={`shrink-0 rounded-full border px-2.5 py-0.5 text-xs font-medium ${badge.classes}`}
              >
                {badge.label}
              </span>
            </div>
          </div>
        );
      })}
      <div className="rounded-xl border border-white/10 bg-white/5 p-3 text-sm text-[#94a3b8]">
        {data.generalAdvice}
      </div>
    </div>
  );
}

function PlateausView({ data }: { data: PlateausData }) {
  return (
    <div className="space-y-3">
      <div className="rounded-xl border border-white/10 bg-white/5 p-4 text-sm leading-relaxed text-white">
        {data.summary}
      </div>
      {data.plateaus.length === 0 ? (
        <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-4 text-sm text-emerald-400">
          No plateaus detected! Your progress is on track.
        </div>
      ) : (
        data.plateaus.map((p, i) => (
          <div
            key={i}
            className="rounded-xl border border-red-500/30 bg-red-500/10 p-4"
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="font-semibold">{p.exerciseName}</p>
                <p className="mt-1 text-sm text-[#94a3b8]">
                  Stalled at {p.currentWeight} kg × {p.stalledReps} reps —{" "}
                  {p.weeksStalled} week{p.weeksStalled !== 1 ? "s" : ""}
                </p>
                <p className="mt-1 text-xs text-[#94a3b8]">
                  Since: {p.stalledSince}
                </p>
              </div>
            </div>
            <div className="mt-3 grid gap-2 sm:grid-cols-2">
              <div className="rounded-lg border border-red-500/20 bg-red-500/5 p-2 text-xs text-red-400">
                <span className="font-medium">Cause:</span> {p.likelyCause}
              </div>
              <div className="rounded-lg border border-blue-500/20 bg-blue-500/5 p-2 text-xs text-blue-400">
                <span className="font-medium">Suggestion:</span> {p.suggestion}
              </div>
            </div>
          </div>
        ))
      )}
    </div>
  );
}

function DeloadView({ data }: { data: DeloadData }) {
  const badge = confidenceBadge(data.confidence);
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <span
          className={`rounded-full border px-3 py-1 text-sm font-medium ${data.recommendDeload ? "border-red-500/30 bg-red-500/10 text-red-400" : "border-emerald-500/30 bg-emerald-500/10 text-emerald-400"}`}
        >
          {data.recommendDeload ? "⚠ Deload recommended" : "✓ Keep training"}
        </span>
        <span
          className={`rounded-full border px-2.5 py-0.5 text-xs font-medium ${badge.classes}`}
        >
          {badge.label} confidence
        </span>
      </div>
      <div className="rounded-xl border border-white/10 bg-white/5 p-4 text-sm leading-relaxed text-white">
        {data.reasoning}
      </div>
      {data.recommendDeload ? (
        <div className="rounded-xl border border-blue-500/30 bg-blue-500/10 p-4">
          <p className="mb-1 text-sm font-semibold text-blue-400">
            Deload protocol
          </p>
          <p className="text-sm text-blue-300">{data.deloadProtocol}</p>
          <Link
            href="/routines#adjustments"
            className="mt-3 inline-flex text-sm font-semibold text-[#eeff00] transition hover:opacity-80"
          >
            Schedule a deload week →
          </Link>
        </div>
      ) : (
        <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-4">
          <p className="mb-1 text-sm font-semibold text-emerald-400">
            Alternative advice
          </p>
          <p className="text-sm text-emerald-300">{data.alternativeAdvice}</p>
        </div>
      )}
    </div>
  );
}

function NextWorkoutView({ data }: { data: NextWorkoutData }) {
  return data.exercises.length === 0 ? (
    <FallbackState message={data.warmupSuggestion} />
  ) : (
    <div className="space-y-3">
      <div className="rounded-xl border border-white/10 bg-white/5 p-4">
        <p className="font-semibold">{data.sessionName}</p>
        <p className="mt-1 text-sm text-[#94a3b8]">Focus: {data.focusArea}</p>
      </div>
      {data.exercises.map((ex, i) => (
        <div
          key={i}
          className="rounded-xl border border-white/10 bg-white/5 p-4"
        >
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="font-semibold">{ex.exerciseName}</p>
              <p className="mt-1 text-sm text-[#94a3b8]">
                {ex.suggestedSets} × {ex.suggestedReps} reps @{" "}
                {ex.suggestedWeight} kg
              </p>
              <p className="mt-1 text-xs text-[#94a3b8]">{ex.reasoning}</p>
            </div>
          </div>
        </div>
      ))}
      <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-3 text-sm text-amber-300">
        <span className="font-medium">Warm-up:</span> {data.warmupSuggestion}
      </div>
    </div>
  );
}

function MonthlySummaryView({ data }: { data: MonthlySummaryData }) {
  return (
    <div className="space-y-4">
      <div className="rounded-xl border border-white/10 bg-white/5 p-4">
        <p className="text-xs text-[#94a3b8]">{data.month}</p>
        <p className="mt-1 text-lg font-semibold">{data.title}</p>
      </div>
      <div className="rounded-xl border border-white/10 bg-white/5 p-4 text-sm leading-relaxed text-white">
        {data.overallAssessment}
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div className="rounded-xl border border-white/10 bg-white/5 p-4">
          <p className="mb-2 text-sm font-semibold">Workout stats</p>
          <div className="space-y-1 text-sm text-[#94a3b8]">
            <p>
              {data.workoutStats.totalSessions} sessions ·{" "}
              {Math.round(data.workoutStats.totalVolume).toLocaleString()}{" "}
              kg·reps total
            </p>
            <p>
              {Math.round(
                data.workoutStats.avgVolumePerSession,
              ).toLocaleString()}{" "}
              avg volume/session
            </p>
            <p>Most trained: {data.workoutStats.mostTrainedMuscleGroup}</p>
            <p>Consistency: {data.workoutStats.consistencyScore}%</p>
          </div>
          {data.prsSet > 0 && (
            <p className="mt-2 text-sm font-medium text-emerald-400">
              {data.prsSet} PRs set this month!
            </p>
          )}
        </div>
        <div className="rounded-xl border border-white/10 bg-white/5 p-4">
          <p className="mb-2 text-sm font-semibold">Nutrition</p>
          <div className="space-y-1 text-sm text-[#94a3b8]">
            <p>
              {Math.round(data.nutritionStats.avgDailyCalories)} avg cal/day
            </p>
            <p>
              {Math.round(data.nutritionStats.avgProteinG)}g protein ·{" "}
              {Math.round(data.nutritionStats.avgCarbsG)}g carbs ·{" "}
              {Math.round(data.nutritionStats.avgFatG)}g fat
            </p>
          </div>
          <p className="mt-1 text-xs text-[#94a3b8]">
            {data.nutritionStats.assessment}
          </p>
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div className="rounded-xl border border-white/10 bg-white/5 p-4">
          <p className="mb-2 text-sm font-semibold">Body changes</p>
          <p className="text-sm text-[#94a3b8]">
            Weight: {data.bodyChanges.weightChange > 0 ? "+" : ""}
            {data.bodyChanges.weightChange.toFixed(1)} kg
          </p>
          <p className="mt-1 text-xs text-[#94a3b8]">
            {data.bodyChanges.measurementChanges}
          </p>
          <p className="mt-1 text-xs text-[#94a3b8]">
            {data.bodyChanges.assessment}
          </p>
        </div>
        {data.achievements.length > 0 && (
          <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-4">
            <p className="mb-2 text-sm font-semibold text-emerald-400">
              Achievements
            </p>
            <ul className="space-y-1">
              {data.achievements.map((a, i) => (
                <li key={i} className="text-sm text-emerald-300">
                  🏆 {a}
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>

      {data.recommendations.length > 0 && (
        <div className="rounded-xl border border-blue-500/30 bg-blue-500/10 p-4">
          <p className="mb-2 text-sm font-semibold text-blue-400">
            Recommendations
          </p>
          <ul className="space-y-1">
            {data.recommendations.map((r, i) => (
              <li key={i} className="pl-3 -indent-3 text-sm text-blue-300">
                • {r}
              </li>
            ))}
          </ul>
        </div>
      )}

      <div className="rounded-xl border border-white/10 bg-white/5 p-3 text-sm text-[#94a3b8]">
        <span className="font-medium">Next month focus:</span>{" "}
        {data.nextMonthFocus}
      </div>
    </div>
  );
}
