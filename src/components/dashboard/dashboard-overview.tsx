"use client";

import Link from "next/link";
import { useMemo, useState, useEffect } from "react";
import { useQuery } from "@tanstack/react-query";
import { motion } from "framer-motion";
import { useClerk } from "@clerk/nextjs";
import {
  Dumbbell,
  Flame,
  Apple,
  Weight,
  Play,
  Trophy,
  Check,
  BarChart3,
  Sparkles,
  CalendarDays,
  LogOut,
  Settings,
  X,
} from "lucide-react";

import { GlassCard } from "@/components/ui/glass-card";
import { GlassStat } from "@/components/ui/glass-stat";
import { PillBadge } from "@/components/ui/pill-badge";
import { Skeleton } from "@/components/ui/skeleton";
import { DailyAnalysisCard } from "@/components/dashboard/daily-analysis";
import { computeStreak } from "@/lib/streak";
import { api } from "@/lib/api";
import { queryKeys } from "@/lib/query-keys";
import { enumLabel, toLocalDateKey, tzOffset } from "@/lib/utils";
import { useIsDemo } from "@/components/demo/use-demo-status";

/* ── Types ── */
interface WorkoutSession {
  id: string;
  name: string | null;
  status: string;
  startedAt: string;
  completedAt?: string | null;
  workoutExercises?: Array<{ id: string; exercise?: { name: string } }>;
}
interface NutritionMeal {
  id: string;
  type: string;
  eatenAt: string;
  items?: Array<{
    quantity: number | string;
    food: {
      calories: number | string;
      proteinGrams: number | string;
      carbGrams: number | string;
      fatGrams: number | string;
    };
  }>;
}
interface WeightLog {
  id: string;
  weightKg: number | string | null;
  loggedAt: string;
}
interface AgendaData {
  hasRoutine: boolean;
  /** A scheduled deload covering today. */
  deload?: { volumeCut: number; intensityCut: number; endDate: string } | null;
  isCompleted?: boolean;
  isRestDay?: boolean;
  isSummaryDay?: boolean;
  routine?: { id: string; name: string };
  template?: {
    id: string;
    name: string;
    exercises: Array<{
      exerciseId: string;
      exerciseName: string;
      primaryMuscleGroup?: string | null;
      targetSets?: number | null;
      targetRepsMin?: number | null;
      targetRepsMax?: number | null;
    }>;
  };
}

/* Inline value skeleton — only the number area of a stat shimmers while its
   own query is pending; the card chrome (label, icon) stays put. */
function StatValueSkeleton() {
  // Same 32px as the text-2xl line it stands in for: no jump on load.
  return <Skeleton className="my-0.5 h-7 w-16" />;
}

export function DashboardOverview() {
  // Day key is the user's LOCAL calendar day, matching how the nutrition GET
  // route groups meals; toISOString() would use UTC and disagree in any
  // non-UTC timezone.
  const today = toLocalDateKey(new Date());
  const [dismissNoRoutine, setDismissNoRoutine] = useState(false);
  const [timeOfDay, setTimeOfDay] = useState<
    "morning" | "afternoon" | "evening"
  >("morning");
  const { signOut } = useClerk();

  useEffect(() => {
    const updateTimeOfDay = () => {
      const hour = new Date().getHours();
      if (hour < 12) setTimeOfDay("morning");
      else if (hour < 17) setTimeOfDay("afternoon");
      else setTimeOfDay("evening");
    };
    updateTimeOfDay();
    const interval = setInterval(updateTimeOfDay, 60000);
    return () => clearInterval(interval);
  }, []);

  // The dashboard shares query keys with the pages that mutate the same data:
  // sessions with the workouts history, meals(date) with the nutrition page,
  // weight with the progress weight log, routineToday with the routines page.
  // A mutation on those pages invalidates the shared key and this view — the
  // streak, daily totals, latest weight, and Today's Workout — refreshes.
  const { data: sessions = [], isPending: sessionsLoading } = useQuery<
    WorkoutSession[]
  >({
    queryKey: queryKeys.sessions,
    queryFn: () => api.get<WorkoutSession[]>("/api/workouts/sessions"),
  });
  const { data: meals = [], isPending: mealsLoading } = useQuery<
    NutritionMeal[]
  >({
    queryKey: queryKeys.meals(today),
    queryFn: () =>
      api.get<NutritionMeal[]>(
        `/api/nutrition/meals?date=${today}&tz=${tzOffset()}`,
      ),
  });
  const { data: weightLogs = [], isPending: weightLoading } = useQuery<
    WeightLog[]
  >({
    queryKey: queryKeys.weight,
    queryFn: () => api.get<WeightLog[]>("/api/weight"),
  });
  const { data: agenda, isPending: agendaLoading } = useQuery<AgendaData>({
    queryKey: queryKeys.routineToday,
    queryFn: () => api.get<AgendaData>(`/api/routines/today?tz=${tzOffset()}`),
  });
  // Fetch active routine to get all rest days for streak calculation
  // The route answers { activeRoutine: {...} | null } — reading `.days` off
  // the envelope (as before) was always undefined, so rest days never
  // protected the streak.
  const { data: activeRoutine } = useQuery<{
    days: Array<{ dayOfWeek: string; isRestDay: boolean }>;
  } | null>({
    queryKey: queryKeys.activeRoutine,
    queryFn: async () =>
      (
        await api.get<{
          activeRoutine: {
            days: Array<{ dayOfWeek: string; isRestDay: boolean }>;
          } | null;
        }>("/api/routines/active")
      ).activeRoutine,
  });

  // The agenda region is the one block we DON'T skeleton: it carries the
  // routine notification the user wants to keep visible. Instead we reserve a
  // fixed-height slot while it loads and when there's nothing to show, so the
  // stats/activity below never get pushed down as the data arrives.
  const agendaReserved = <div className="mb-8 h-32" aria-hidden />;

  const summary = useMemo(() => {
    const totals = meals.reduce(
      (acc, m) => {
        m.items?.forEach((i) => {
          acc.cals += Number(i.food.calories || 0) * Number(i.quantity || 0);
          acc.protein +=
            Number(i.food.proteinGrams || 0) * Number(i.quantity || 0);
        });
        return acc;
      },
      { cals: 0, protein: 0 },
    );
    const completed = sessions.filter((s) => s.status === "COMPLETED");
    // Prefer the completion timestamp; fall back to start time. (The API
    // exposes `completedAt`, not `finishedAt` — the old field name never
    // existed on the payload, so the streak was bucketing by start time.)
    const completedDates = completed
      .map((s) => new Date(s.completedAt ?? s.startedAt))
      .filter((d) => !Number.isNaN(d.getTime()));

    // Build set of rest day names from active routine
    const restDayNames = new Set<string>();
    if (activeRoutine?.days) {
      activeRoutine.days.forEach((day) => {
        if (day.isRestDay) {
          restDayNames.add(day.dayOfWeek);
        }
      });
    }

    // Real consecutive-day streak (a missed day breaks it), bucketed on the
    // user's local calendar day — not a count of unique days.
    // Rest days (from active routine) do NOT break the streak.
    const streak = computeStreak(completedDates, new Date(), restDayNames);
    // "Sessions this week": completed in the last 7 days including today.
    const weekAgo = new Date();
    weekAgo.setDate(weekAgo.getDate() - 6);
    weekAgo.setHours(0, 0, 0, 0);
    const workoutsThisWeek = completedDates.filter((d) => d >= weekAgo).length;
    return { totals, streak, workoutsThisWeek, latestWeight: weightLogs[0] };
  }, [meals, sessions, weightLogs, activeRoutine]);

  const quickLinks = [
    { href: "/workouts", label: "Workouts", icon: Dumbbell },
    { href: "/nutrition", label: "Nutrition", icon: Apple },
    { href: "/coaching", label: "Coaching", icon: Sparkles },
    { href: "/exercises", label: "Exercises", icon: BarChart3 },
    { href: "/routines", label: "Routine", icon: CalendarDays },
    { href: "/analytics", label: "Analytics", icon: Trophy },
  ];

  const isDemo = useIsDemo();

  // A demo visitor has no Clerk session to sign out of: ending the demo
  // revokes it server-side instead (full page load, nothing left cached).
  const handleLogout = () => {
    if (isDemo) {
      void api
        .post("/api/demo/end")
        .catch(() => {})
        .finally(() => window.location.assign("/"));
      return;
    }
    void signOut({ redirectUrl: "/" });
  };

  const greeting =
    timeOfDay === "morning"
      ? "Good morning"
      : timeOfDay === "afternoon"
        ? "Good afternoon"
        : "Good evening";

  return (
    <main className="min-h-dvh bg-[#0a0c10] pb-28">
      <div className="mx-auto max-w-6xl px-4 pt-8 sm:px-6 lg:px-8">
        {/* ── Header ── */}
        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          className="mb-8 flex items-start justify-between gap-4"
        >
          <div className="flex min-w-0 flex-col gap-1.5">
            <h1 className="font-heading text-3xl font-bold tracking-tight text-white sm:text-4xl">
              {greeting}
            </h1>
            <p className="text-sm text-[#94a3b8]">
              {new Date().toLocaleDateString("en-US", {
                weekday: "long",
                month: "long",
                day: "numeric",
              })}
            </p>
            {/* Phones: under the date, so the greeting keeps its width (the
                pill, log-out and the menu button left it ~90px). */}
            <PillBadge variant="lime" className="mt-1 self-start sm:hidden">
              <Flame className="mr-1 -ml-0.5 h-3 w-3" />
              {summary.streak} day streak
            </PillBadge>
          </div>
          <div className="flex shrink-0 items-center gap-3 pr-14 sm:pr-0">
            <PillBadge variant="lime" className="hidden sm:inline-flex">
              <Flame className="mr-1 -ml-0.5 h-3 w-3" />
              {summary.streak} day streak
            </PillBadge>
            <Link
              href="/settings"
              aria-label="Settings"
              title="Settings"
              // Phones reach Settings from the menu; here it would squeeze
              // the greeting onto two lines.
              className="hidden size-9 items-center justify-center rounded-full border border-white/10 bg-white/5 text-[#94a3b8] transition hover:border-white/20 hover:text-white sm:flex"
            >
              <Settings className="h-4 w-4" />
            </Link>
            <button
              type="button"
              onClick={handleLogout}
              aria-label={isDemo ? "End demo" : "Log out"}
              title={isDemo ? "End demo" : "Log out"}
              className="flex size-9 items-center justify-center rounded-full border border-white/10 bg-white/5 text-[#94a3b8] transition hover:border-white/20 hover:text-white"
            >
              <LogOut className="h-4 w-4" />
            </button>
          </div>
        </motion.div>

        {/* ── Agenda region (reserved slot — no layout shift) ──
            The routine notification stays visible (not skeletoned) but its
            slot is fixed-height while loading and when empty, so it can never
            shove the content below it down as data streams in. */}
        {agendaLoading ? (
          <Skeleton className="mb-8 h-32 w-full rounded-3xl" />
        ) : agenda?.isRestDay ? (
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.1 }}
            className="glass-card mb-8 flex flex-col gap-4 p-6 sm:flex-row sm:items-center sm:justify-between"
          >
            <div>
              <p className="text-xs font-semibold tracking-wider text-blue-400 uppercase">
                REST DAY
              </p>
              <p className="mt-2 text-lg text-[#94a3b8]">
                Recovery is part of the progress. Take it easy today.
              </p>
            </div>
            <Link
              href="/coaching"
              className="glass-button-lime inline-flex shrink-0 items-center gap-2 px-6 py-3.5 text-sm"
            >
              <Sparkles className="h-4 w-4" />
              View Weekly Analysis
            </Link>
          </motion.div>
        ) : agenda && !agenda.hasRoutine && !dismissNoRoutine ? (
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.1 }}
            className="glass-card mb-8 flex items-start justify-between gap-4 p-6"
          >
            <div>
              <p className="text-xs font-semibold tracking-wider text-[#eeff00] uppercase">
                NO ROUTINE SET
              </p>
              <p className="mt-2 text-sm leading-6 text-[#94a3b8]">
                Set a weekly routine to see today&apos;s workout here. Until
                then, your dashboard stays focused on your stats.
              </p>
              <div className="mt-4 flex flex-wrap gap-2">
                <Link
                  href="/workouts/programs"
                  className="glass-button-lime inline-flex items-center px-4 py-2 text-xs"
                >
                  Pick a program
                </Link>
                <Link
                  href="/routines"
                  className="inline-flex items-center rounded-xl border border-white/10 bg-white/5 px-4 py-2 text-xs font-semibold text-white transition hover:bg-white/10"
                >
                  Build my own
                </Link>
              </div>
            </div>
            <button
              onClick={() => setDismissNoRoutine(true)}
              aria-label="Dismiss message"
              className="flex size-8 shrink-0 items-center justify-center rounded-full border border-white/10 bg-white/5 text-[#94a3b8] transition hover:border-white/20 hover:text-white"
            >
              <X className="h-4 w-4" />
            </button>
          </motion.div>
        ) : agenda?.hasRoutine && agenda?.template ? (
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.1 }}
            className="glass-card mb-8 overflow-hidden"
          >
            <div className="flex flex-col gap-4 p-6 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <p className="text-xs font-semibold tracking-wider text-[#eeff00] uppercase">
                  TODAY&apos;S WORKOUT
                  {agenda.deload && (
                    <span className="ml-2 text-sky-300">· Deload week</span>
                  )}
                </p>
                <h2 className="font-heading mt-2 text-2xl font-bold tracking-tight text-white">
                  {agenda.template.name}
                </h2>
                <p className="mt-2 text-sm text-[#94a3b8]">
                  {agenda.isCompleted
                    ? "Completed — nice work today."
                    : `${agenda.template.exercises.length} exercises`}
                </p>
              </div>
              {agenda.isCompleted ? (
                <div className="flex shrink-0 flex-wrap items-center gap-3">
                  {/* A status, not a button — so it shouldn't look like one. */}
                  <span className="inline-flex cursor-default items-center gap-2 rounded-xl border border-[#eeff00]/30 bg-[#eeff00]/10 px-5 py-3 text-sm font-semibold text-[#eeff00]">
                    <Check className="h-4 w-4" />
                    Done
                  </span>
                  {/* On wide screens the analysis card is already in view. */}
                  <button
                    type="button"
                    onClick={() =>
                      document
                        .getElementById("daily-analysis-card")
                        ?.scrollIntoView({ behavior: "smooth", block: "start" })
                    }
                    className="glass-button-lime inline-flex cursor-pointer items-center gap-2 px-4 py-3 text-sm sm:hidden"
                  >
                    <BarChart3 className="h-4 w-4" />
                    View analysis
                  </button>
                </div>
              ) : (
                <Link
                  href={`/workouts/active?start=${agenda.template.id}`}
                  className="glass-button-lime inline-flex shrink-0 items-center justify-center gap-2 px-6 py-3.5 text-sm"
                >
                  <Play className="h-4 w-4 fill-current" />
                  Start workout
                </Link>
              )}
            </div>
            <div className="border-t border-white/10 px-6 py-4">
              <div className="flex flex-wrap gap-2">
                {agenda.template.exercises.slice(0, 6).map((ex, i) => (
                  <span
                    key={i}
                    className="rounded-full border border-white/10 bg-white/5 px-3 py-1 text-xs text-[#94a3b8]"
                  >
                    {ex.exerciseName}
                  </span>
                ))}
                {agenda.template.exercises.length > 6 && (
                  <span className="rounded-full border border-[#eeff00]/20 bg-[#eeff00]/10 px-3 py-1 text-xs text-[#eeff00]">
                    +{agenda.template.exercises.length - 6} more
                  </span>
                )}
              </div>
            </div>
          </motion.div>
        ) : agenda?.hasRoutine && agenda?.isRestDay ? (
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.1 }}
            className="glass-card mb-8 p-6 text-center"
          >
            <p className="text-xs font-semibold tracking-wider text-[#eeff00] uppercase">
              REST DAY
            </p>
            <p className="mt-2 text-lg text-[#94a3b8]">
              Recovery is part of the progress. Take it easy today.
            </p>
          </motion.div>
        ) : agenda?.hasRoutine ? (
          // Has a routine, but today has no workout scheduled and isn't a rest
          // day (e.g. a summary day, or a routine entry with no template).
          // Show a real card instead of an empty reserved slot — the old
          // `else → agendaReserved` branch left a blank h-32 gap for these
          // accounts, which read as "the popup is invisible."
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.1 }}
            className="glass-card mb-8 flex items-start justify-between gap-4 p-6"
          >
            <div>
              <p className="text-xs font-semibold tracking-wider text-[#eeff00] uppercase">
                {agenda.isSummaryDay
                  ? "WEEKLY SUMMARY DAY"
                  : "NO WORKOUT TODAY"}
              </p>
              <p className="mt-2 text-sm leading-6 text-[#94a3b8]">
                {agenda.isSummaryDay
                  ? "Today is your weekly summary. Review your progress and plan ahead."
                  : agenda.routine?.name
                    ? `Nothing scheduled for today in “${agenda.routine.name}”. Your next session will show up here automatically.`
                    : "Nothing scheduled for today. Your next session will show up here automatically."}
              </p>
            </div>
            <Link
              href="/routines"
              className="glass-button-lime inline-flex shrink-0 items-center gap-2 px-4 py-2.5 text-xs"
            >
              View routine
            </Link>
          </motion.div>
        ) : (
          agendaReserved
        )}

        {/* ── Stats Grid (skeleton while loading) ── */}
        <motion.div
          initial="hidden"
          animate="visible"
          variants={{
            hidden: {},
            visible: {
              transition: { staggerChildren: 0.06, delayChildren: 0.15 },
            },
          }}
          className="mb-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-4"
        >
          {[
            {
              label: "WORKOUTS THIS WEEK",
              loading: sessionsLoading,
              value: summary.workoutsThisWeek,
              icon: Dumbbell,
              trend:
                !sessionsLoading && summary.workoutsThisWeek > 0
                  ? ("up" as const)
                  : undefined,
            },
            {
              label: "CALORIES TODAY",
              loading: mealsLoading,
              value: `${Math.round(summary.totals.cals)}`,
              icon: Flame,
            },
            {
              label: "PROTEIN TODAY",
              loading: mealsLoading,
              value: `${Math.round(summary.totals.protein)}g`,
              icon: Apple,
            },
            {
              label: "LATEST WEIGHT",
              loading: weightLoading,
              value: summary.latestWeight
                ? `${Number(summary.latestWeight.weightKg ?? 0).toFixed(1)} kg`
                : "—",
              icon: Weight,
            },
          ].map((stat) => (
            <motion.div
              key={stat.label}
              variants={{
                hidden: { opacity: 0, y: 20 },
                visible: {
                  opacity: 1,
                  y: 0,
                  transition: { type: "spring", stiffness: 350, damping: 25 },
                },
              }}
            >
              <GlassStat
                label={stat.label}
                value={stat.loading ? <StatValueSkeleton /> : stat.value}
                icon={stat.icon}
                trend={stat.trend}
                hover={false}
              />
            </motion.div>
          ))}
        </motion.div>

        {/* ── Quick Action Grid ── */}
        <div className="mb-8">
          <h2 className="font-heading mb-4 text-lg font-bold text-white">
            Quick actions
          </h2>
          <div className="grid grid-cols-3 gap-3 sm:grid-cols-6">
            {quickLinks.map((link) => {
              const Icon = link.icon;
              return (
                <Link key={link.href} href={link.href}>
                  <motion.div
                    whileHover={{ scale: 1.03, y: -2 }}
                    whileTap={{ scale: 0.97 }}
                    className="glass-card-hover flex cursor-pointer flex-col items-center gap-2 p-4 text-center"
                  >
                    <div className="flex size-10 items-center justify-center rounded-xl bg-[#eeff00]/10">
                      <Icon className="h-5 w-5 text-[#eeff00]" />
                    </div>
                    <span className="text-xs font-medium text-[#94a3b8]">
                      {link.label}
                    </span>
                  </motion.div>
                </Link>
              );
            })}
          </div>
        </div>

        {/* ── AI Daily Analysis ── */}
        <DailyAnalysisCard isRestDay={agenda?.isRestDay ?? false} />

        {/* ── Recent Activity ── */}
        <GlassCard hover={false} className="p-5">
          <div className="mb-4 flex items-center justify-between">
            <div>
              <h3 className="font-heading text-lg font-bold text-white">
                Recent activity
              </h3>
              <p className="mt-0.5 text-xs text-[#94a3b8]">
                Your latest workout sessions.
              </p>
            </div>
            <Link
              href="/workouts"
              className="shrink-0 text-xs text-[#eeff00] transition hover:underline"
            >
              View all
            </Link>
          </div>

          {sessionsLoading ? (
            <div className="space-y-3">
              {[0, 1, 2].map((i) => (
                <div
                  key={i}
                  className="flex items-center justify-between rounded-xl bg-white/5 p-3"
                >
                  <div className="space-y-2">
                    <Skeleton className="h-4 w-32" />
                    <Skeleton className="h-3 w-24" />
                  </div>
                  <Skeleton className="h-6 w-14 rounded-full" />
                </div>
              ))}
            </div>
          ) : sessions.length === 0 ? (
            <div className="rounded-xl border border-dashed border-white/10 p-6 text-center text-sm text-[#94a3b8]">
              No workout sessions yet. Start your first one to build momentum.
            </div>
          ) : (
            <div className="space-y-2">
              {sessions.slice(0, 3).map((session, i) => (
                <motion.div
                  key={session.id}
                  initial={{ opacity: 0, x: -10 }}
                  animate={{ opacity: 1, x: 0 }}
                  transition={{ delay: 0.3 + i * 0.05 }}
                  className="flex items-center justify-between gap-3 rounded-xl bg-white/5 p-3"
                >
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium text-white">
                      {session.name ?? "Workout"}
                    </p>
                    <p className="text-xs text-[#94a3b8]">
                      {new Date(session.startedAt).toLocaleDateString("en-US", {
                        month: "short",
                        day: "numeric",
                        hour: "numeric",
                        minute: "2-digit",
                      })}
                    </p>
                  </div>
                  {session.status === "COMPLETED" ? (
                    <span className="shrink-0 rounded-full border border-[#eeff00]/20 bg-[#eeff00]/10 px-2.5 py-0.5 text-xs font-medium text-[#eeff00]">
                      Done
                    </span>
                  ) : session.status === "IN_PROGRESS" ? (
                    <span className="shrink-0 rounded-full border border-[#3b82f6]/20 bg-[#3b82f6]/10 px-2.5 py-0.5 text-xs font-medium text-[#3b82f6]">
                      Live
                    </span>
                  ) : (
                    <span className="shrink-0 rounded-full border border-white/10 bg-white/5 px-2.5 py-0.5 text-xs text-[#94a3b8]">
                      {session.status === "CANCELED"
                        ? "Discarded"
                        : enumLabel(session.status)}
                    </span>
                  )}
                </motion.div>
              ))}
            </div>
          )}
        </GlassCard>
      </div>
    </main>
  );
}
