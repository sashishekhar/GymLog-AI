"use client";

import { useState, useCallback } from "react";
import Link from "next/link";
import { motion } from "framer-motion";
import dynamic from "next/dynamic";
import {
  QueryClient,
  QueryClientProvider,
  useQuery,
} from "@tanstack/react-query";
import {
  GlassCard,
  GlassCardHeader,
  GlassCardTitle,
  GlassCardDescription,
} from "@/components/ui/glass-card";
import { GlassStat } from "@/components/ui/glass-stat";
import {
  TimeRangeSelector,
  type TimeRangeValue,
} from "@/components/analytics/time-range-selector";
import { EmptyState } from "@/components/ui/empty-state";
import { SkeletonChart } from "@/components/ui/skeleton";
import {
  Dumbbell,
  TrendingUp,
  Trophy,
  Flame,
  Weight,
  CheckCircle,
} from "lucide-react";

const VolumeTrendChart = dynamic(
  () => import("./volume-trend-chart").then((m) => m.VolumeTrendChart),
  {
    ssr: false,
    loading: () => <SkeletonChart className="h-[300px]" />,
  },
);

const MuscleGroupChart = dynamic(
  () => import("./muscle-group-chart").then((m) => m.MuscleGroupChart),
  {
    ssr: false,
    loading: () => <SkeletonChart className="h-[300px]" />,
  },
);

const PRProgressionChart = dynamic(
  () => import("./pr-progression-chart").then((m) => m.PRProgressionChart),
  {
    ssr: false,
    loading: () => <SkeletonChart className="h-[350px]" />,
  },
);

const NutritionChart = dynamic(
  () => import("./nutrition-chart").then((m) => m.NutritionChart),
  {
    ssr: false,
    loading: () => <SkeletonChart className="h-[300px]" />,
  },
);

const BodyCompositionChart = dynamic(
  () => import("./body-composition-chart").then((m) => m.BodyCompositionChart),
  {
    ssr: false,
    loading: () => <SkeletonChart className="h-[350px]" />,
  },
);

const ConsistencyChart = dynamic(
  () => import("./consistency-chart").then((m) => m.ConsistencyChart),
  {
    ssr: false,
    loading: () => <SkeletonChart className="h-[400px]" />,
  },
);

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 5 * 60 * 1000,
      refetchOnWindowFocus: false,
      retry: 1,
    },
  },
});

function fetchAnalytics(endpoint: string, range: TimeRangeValue) {
  return fetch(`/api/analytics/${endpoint}?range=${range}`).then((res) => {
    if (!res.ok) throw new Error(`Failed to fetch ${endpoint}`);
    return res.json();
  });
}

function useAnalytics(range: TimeRangeValue) {
  const volumeQuery = useQuery({
    queryKey: ["analytics", "volume", range],
    queryFn: () => fetchAnalytics("volume", range),
  });

  const muscleGroupsQuery = useQuery({
    queryKey: ["analytics", "muscle-groups", range],
    queryFn: () => fetchAnalytics("muscle-groups", range),
  });

  const prsQuery = useQuery({
    queryKey: ["analytics", "prs", range],
    queryFn: () => fetchAnalytics("prs", range),
  });

  const nutritionQuery = useQuery({
    queryKey: ["analytics", "nutrition", range],
    queryFn: () => fetchAnalytics("nutrition", range),
  });

  const bodyCompositionQuery = useQuery({
    queryKey: ["analytics", "body-composition", range],
    queryFn: () => fetchAnalytics("body-composition", range),
  });

  const consistencyQuery = useQuery({
    queryKey: ["analytics", "consistency", range],
    queryFn: () => fetchAnalytics("consistency", range),
  });

  return {
    volume: volumeQuery,
    muscleGroups: muscleGroupsQuery,
    prs: prsQuery,
    nutrition: nutritionQuery,
    bodyComposition: bodyCompositionQuery,
    consistency: consistencyQuery,
    isLoading:
      volumeQuery.isLoading ||
      muscleGroupsQuery.isLoading ||
      prsQuery.isLoading ||
      nutritionQuery.isLoading ||
      bodyCompositionQuery.isLoading ||
      consistencyQuery.isLoading,
  };
}

function SectionWrapper({
  title,
  description,
  children,
  timeRange,
  onTimeRangeChange,
}: {
  title: string;
  description?: string;
  children: React.ReactNode;
  timeRange: TimeRangeValue;
  onTimeRangeChange: (value: string) => void;
}) {
  return (
    <GlassCard hover={false} className="p-5">
      <GlassCardHeader>
        <div className="flex w-full flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <GlassCardTitle>{title}</GlassCardTitle>
            {description && (
              <GlassCardDescription>{description}</GlassCardDescription>
            )}
          </div>
          <TimeRangeSelector value={timeRange} onChange={onTimeRangeChange} />
        </div>
      </GlassCardHeader>
      {children}
    </GlassCard>
  );
}

function AnalyticsDashboardInner() {
  const [timeRange, setTimeRange] = useState<TimeRangeValue>("30d");

  const { volume, muscleGroups, prs, nutrition, bodyComposition, consistency } =
    useAnalytics(timeRange);

  const handleTimeRangeChange = useCallback((value: string) => {
    setTimeRange(value as TimeRangeValue);
  }, []);

  return (
    <main className="min-h-dvh bg-[#0a0c10] pb-28">
      <div className="mx-auto max-w-6xl px-4 pt-8 sm:px-6 lg:px-8">
        <motion.div
          initial={{ opacity: 0, y: -10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.4 }}
          className="mb-8"
        >
          <Link
            href="/dashboard"
            className="text-sm font-semibold text-[#EEFF00] transition hover:opacity-80"
          >
            ← Back to dashboard
          </Link>
          <h1 className="font-heading text-3xl font-bold tracking-tight text-white">
            Analytics
          </h1>
          <p className="mt-2 text-[#94a3b8]">
            Deep insights into your training, nutrition, and body composition
            trends.
          </p>
        </motion.div>

        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.4, delay: 0.1 }}
          className="mb-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6"
        >
          <GlassStat
            label="COMPLETED SESSIONS"
            value={volume.data?.completedSessions ?? 0}
            icon={Dumbbell}
          />
          <GlassStat
            label="TOTAL VOLUME"
            value={
              volume.data?.totalVolume
                ? volume.data.totalVolume.toLocaleString()
                : "0"
            }
            icon={TrendingUp}
          />
          <GlassStat
            label="TOTAL PRS"
            value={prs.data?.totalPRs ?? 0}
            icon={Trophy}
          />
          <GlassStat
            label="AVG DAILY CALORIES"
            value={
              nutrition.data?.averages?.calories
                ? nutrition.data.averages.calories.toLocaleString()
                : "0"
            }
            icon={Flame}
          />
          <GlassStat
            label="CURRENT WEIGHT"
            value={
              bodyComposition.data?.weight?.[
                bodyComposition.data.weight.length - 1
              ]?.weightKg
                ? `${bodyComposition.data.weight[bodyComposition.data.weight.length - 1].weightKg.toFixed(1)} kg`
                : "—"
            }
            icon={Weight}
          />
          <GlassStat
            label="ADHERENCE RATE"
            value={
              consistency.data?.adherenceRate != null
                ? `${consistency.data.adherenceRate}%`
                : "—"
            }
            icon={CheckCircle}
          />
        </motion.div>

        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.4, delay: 0.2 }}
          className="space-y-6"
        >
          <SectionWrapper
            title="Volume Trends"
            description="Weekly and monthly training volume over time"
            timeRange={timeRange}
            onTimeRangeChange={handleTimeRangeChange}
          >
            {volume.isLoading ? (
              <SkeletonChart className="h-[300px]" />
            ) : (volume.data?.weeklyTrend?.some(
                (p: { volume: number }) => p.volume > 0,
              ) ??
                false) ||
              (volume.data?.monthlyTrend?.some(
                (p: { volume: number }) => p.volume > 0,
              ) ??
                false) ? (
              <VolumeTrendChart data={volume.data} timeRange={timeRange} />
            ) : (
              <EmptyState
                title="No volume data yet"
                message="Complete a workout session with sets to populate this view."
              />
            )}
          </SectionWrapper>

          <SectionWrapper
            title="Muscle Group Distribution"
            description="Volume breakdown by primary muscle group"
            timeRange={timeRange}
            onTimeRangeChange={handleTimeRangeChange}
          >
            {muscleGroups.isLoading ? (
              <SkeletonChart className="h-[300px]" />
            ) : muscleGroups.data?.muscleGroups?.length ? (
              <MuscleGroupChart data={muscleGroups.data} />
            ) : (
              <EmptyState
                title="No muscle group data yet"
                message="Log exercises in your workouts to see volume distribution."
              />
            )}
          </SectionWrapper>

          <SectionWrapper
            title="PR Progression"
            description="Personal record progression across exercises"
            timeRange={timeRange}
            onTimeRangeChange={handleTimeRangeChange}
          >
            {prs.isLoading ? (
              <SkeletonChart className="h-[350px]" />
            ) : prs.data?.timeline?.length ? (
              <PRProgressionChart data={prs.data} />
            ) : (
              <EmptyState
                title="No PR data yet"
                message="Complete workouts with heavy sets to track personal records."
              />
            )}
          </SectionWrapper>

          <SectionWrapper
            title="Nutrition Trends"
            description="Daily and weekly calorie and macro intake"
            timeRange={timeRange}
            onTimeRangeChange={handleTimeRangeChange}
          >
            {nutrition.isLoading ? (
              <SkeletonChart className="h-[300px]" />
            ) : nutrition.data?.daily?.length ? (
              <NutritionChart data={nutrition.data} timeRange={timeRange} />
            ) : (
              <EmptyState
                title="No nutrition data yet"
                message="Log meals to see your calorie and macro trends."
              />
            )}
          </SectionWrapper>

          <SectionWrapper
            title="Body Composition"
            description="Weight and measurements over time"
            timeRange={timeRange}
            onTimeRangeChange={handleTimeRangeChange}
          >
            {bodyComposition.isLoading ? (
              <SkeletonChart className="h-[350px]" />
            ) : bodyComposition.data?.weight?.length ||
              bodyComposition.data?.measurements?.length ? (
              <BodyCompositionChart data={bodyComposition.data} />
            ) : (
              <EmptyState
                title="No body composition data yet"
                message="Log your weight and measurements to track changes."
              />
            )}
          </SectionWrapper>

          <SectionWrapper
            title="Consistency & Adherence"
            description="Workout frequency, streaks, and routine adherence"
            timeRange={timeRange}
            onTimeRangeChange={handleTimeRangeChange}
          >
            {consistency.isLoading ? (
              <SkeletonChart className="h-[400px]" />
            ) : consistency.data?.weeklyActivity?.length ? (
              <ConsistencyChart data={consistency.data} />
            ) : (
              <EmptyState
                title="No consistency data yet"
                message="Complete workout sessions to track your consistency."
              />
            )}
          </SectionWrapper>
        </motion.div>
      </div>
    </main>
  );
}

export function AnalyticsDashboard() {
  return (
    <QueryClientProvider client={queryClient}>
      <AnalyticsDashboardInner />
    </QueryClientProvider>
  );
}
