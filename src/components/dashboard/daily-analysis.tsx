"use client";

import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { motion } from "framer-motion";
import {
  Dumbbell,
  TrendingUp,
  AlertTriangle,
  Lightbulb,
  Zap,
  RefreshCw,
  CheckCircle,
  Target,
  Moon,
  Sparkles,
} from "lucide-react";

import { PillBadge } from "@/components/ui/pill-badge";
import { Skeleton } from "@/components/ui/skeleton";
import { api } from "@/lib/api";
import { queryKeys } from "@/lib/query-keys";
import { toLocalDateKey, tzOffset } from "@/lib/utils";

interface DailyAnalysis {
  summary: string;
  strengths: string[];
  areasForImprovement: string[];
  recommendations: string[];
  volumeAssessment: string;
  intensityAssessment: string;
  recoveryNotes?: string;
}

interface AnalysisItemProps {
  icon: React.ReactNode;
  title: string;
  items: string[];
  color: string;
  bgColor: string;
  borderColor: string;
  emptyMessage?: string;
}

function AnalysisItem({
  icon,
  title,
  items,
  color,
  bgColor,
  borderColor,
  emptyMessage = "No items yet",
}: AnalysisItemProps) {
  if (items.length === 0) {
    return (
      <div className={`rounded-xl border ${borderColor} ${bgColor} p-4`}>
        <div
          className="flex items-center gap-2 text-sm font-medium"
          style={{ color }}
        >
          {icon}
          <span>{title}</span>
        </div>
        <p className="mt-2 text-sm" style={{ color: "#94a3b8" }}>
          {emptyMessage}
        </p>
      </div>
    );
  }

  return (
    <div className={`rounded-xl border ${borderColor} ${bgColor} p-4`}>
      <div
        className="flex items-center gap-2 text-sm font-medium"
        style={{ color }}
      >
        {icon}
        <span>{title}</span>
      </div>
      <ul className="mt-3 space-y-2">
        {items.map((item, index) => (
          <li
            key={index}
            className="flex items-start gap-2 text-sm leading-relaxed"
            style={{ color: "#e2e8f0" }}
          >
            <span
              className="mt-2 h-1.5 w-1.5 flex-shrink-0 rounded-full"
              style={{ backgroundColor: color }}
            />
            <span>{item}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

function AnalysisSkeleton() {
  return (
    <div className="space-y-4" aria-hidden>
      <div className="rounded-xl border border-white/10 bg-white/5 p-4">
        <Skeleton className="mb-2 h-4 w-1/4" />
        <Skeleton className="h-4 w-3/4" />
      </div>
      <div className="grid gap-4 lg:grid-cols-3">
        {[0, 1, 2].map((i) => (
          <div
            key={i}
            className="rounded-xl border border-white/10 bg-white/5 p-4"
          >
            <Skeleton className="mb-3 h-4 w-1/3" />
            <div className="space-y-2">
              <Skeleton className="h-3 w-full" />
              <Skeleton className="h-3 w-5/6" />
              <Skeleton className="h-3 w-4/5" />
            </div>
          </div>
        ))}
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        {[0, 1].map((i) => (
          <div
            key={i}
            className="rounded-xl border border-white/10 bg-white/5 p-4"
          >
            <Skeleton className="mb-3 h-4 w-1/3" />
            <Skeleton className="h-3 w-full" />
          </div>
        ))}
      </div>
    </div>
  );
}

interface DailyAnalysisCardProps {
  isRestDay?: boolean;
}

export function DailyAnalysisCard({
  isRestDay = false,
}: DailyAnalysisCardProps) {
  const today = toLocalDateKey(new Date());
  const [rotate, setRotate] = useState(0);

  const { data, isLoading, isError, refetch } = useQuery<{
    data: DailyAnalysis;
  }>({
    queryKey: queryKeys.dailyAnalysis(today),
    queryFn: () =>
      api.get<{ data: DailyAnalysis }>(
        `/api/ai/coach/daily-analysis?date=${today}&tz=${tzOffset()}`,
      ),
    staleTime: 1000 * 60 * 60, // 1 hour - analysis doesn't change during the day
    gcTime: 1000 * 60 * 60 * 24, // 24 hours
  });

  const analysis = data?.data;
  const hasAnalysis = useMemo(() => {
    if (!analysis) return false;
    return (
      analysis.strengths.length > 0 ||
      analysis.areasForImprovement.length > 0 ||
      analysis.recommendations.length > 0
    );
  }, [analysis]);

  const handleRefresh = () => {
    setRotate((prev) => prev + 360);
    refetch();
  };

  if (isLoading) {
    return (
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        className="glass-card mb-8 p-6"
      >
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex min-w-0 items-center gap-2">
            <div className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-[#eeff00]/10">
              <Zap className="h-5 w-5 text-[#eeff00]" />
            </div>
            <div>
              <p className="text-xs font-semibold tracking-wider text-[#eeff00] uppercase">
                AI Daily Analysis
              </p>
              <p className="text-xs text-[#94a3b8]">
                Your workout intelligence
              </p>
            </div>
          </div>
        </div>
        <AnalysisSkeleton />
      </motion.div>
    );
  }

  if (isError) {
    return (
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        className="glass-card mb-8 p-6"
      >
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex min-w-0 items-center gap-2">
            <div className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-red-500/10">
              <AlertTriangle className="h-5 w-5 text-red-400" />
            </div>
            <div>
              <p className="text-xs font-semibold tracking-wider text-red-400 uppercase">
                AI Daily Analysis
              </p>
              <p className="text-xs text-[#94a3b8]">Unable to load analysis</p>
            </div>
          </div>
        </div>
        <div className="py-4 text-center">
          <p className="mb-4 text-sm text-[#94a3b8]">
            Couldn&apos;t load your daily analysis. Try again later.
          </p>
          <button
            type="button"
            onClick={() => refetch()}
            className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-white/10 bg-white/5 px-4 py-2 text-sm font-medium text-white transition hover:bg-white/10"
          >
            <RefreshCw className="h-4 w-4" />
            Retry
          </button>
        </div>
      </motion.div>
    );
  }

  if (!hasAnalysis) {
    if (isRestDay) {
      return (
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          className="glass-card mb-8 p-6"
        >
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <div className="flex min-w-0 items-center gap-2">
              <div className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-blue-500/10">
                <Moon className="h-5 w-5 text-blue-400" />
              </div>
              <div>
                <p className="text-xs font-semibold tracking-wider text-blue-400 uppercase">
                  AI Daily Analysis
                </p>
                <p className="text-xs text-[#94a3b8]">
                  Your workout intelligence
                </p>
              </div>
            </div>
            <PillBadge variant="blue">
              <Sparkles className="mr-1 -ml-0.5 inline h-3 w-3" />
              Rest Day
            </PillBadge>
          </div>
          <div className="rounded-xl border border-dashed border-blue-500/20 bg-blue-500/5 py-8 text-center">
            <Moon className="mx-auto h-12 w-12 text-blue-400" />
            <p className="mt-4 text-sm text-[#94a3b8]">
              Today is a rest day. Recovery is part of the progress.
            </p>
            <p className="mt-2 text-xs text-[#64748b]">
              Your analysis will be ready after your next workout.
            </p>
          </div>
        </motion.div>
      );
    }

    return (
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        className="glass-card mb-8 p-6"
      >
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex min-w-0 items-center gap-2">
            <div className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-[#eeff00]/10">
              <Zap className="h-5 w-5 text-[#eeff00]" />
            </div>
            <div>
              <p className="text-xs font-semibold tracking-wider text-[#eeff00] uppercase">
                AI Daily Analysis
              </p>
              <p className="text-xs text-[#94a3b8]">
                Your workout intelligence
              </p>
            </div>
          </div>
          <PillBadge variant="lime">
            <CheckCircle className="mr-1 -ml-0.5 inline h-3 w-3" />
            Complete a workout
          </PillBadge>
        </div>
        <div className="rounded-xl border border-dashed border-white/10 bg-white/5 py-8 text-center">
          <Zap className="mx-auto h-12 w-12 text-[#94a3b8]" />
          <p className="mt-4 text-sm text-[#94a3b8]">
            {analysis?.summary ??
              "Complete a workout today to unlock your personalized AI analysis."}
          </p>
        </div>
      </motion.div>
    );
  }

  return (
    <motion.div
      id="daily-analysis-card"
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      className="glass-card mb-8 p-6"
    >
      <div className="mb-6 flex items-center justify-between gap-3">
        <div className="flex min-w-0 items-center gap-2">
          <div className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-[#eeff00]/10">
            <Zap className="h-5 w-5 text-[#eeff00]" />
          </div>
          <div>
            <p className="text-xs font-semibold tracking-wider text-[#eeff00] uppercase">
              Today&apos;s Analysis
            </p>
            <p className="text-xs text-[#94a3b8]">Your workout intelligence</p>
          </div>
        </div>
        <button
          onClick={handleRefresh}
          aria-label="Refresh analysis"
          className="flex size-8 shrink-0 cursor-pointer items-center justify-center rounded-full border border-white/10 bg-white/5 text-[#94a3b8] transition hover:border-white/20 hover:text-white"
        >
          <RefreshCw
            className="h-4 w-4"
            style={{
              transform: `rotate(${rotate}deg)`,
              transition: "transform 0.5s cubic-bezier(0.16, 1, 0.3, 1)",
            }}
          />
        </button>
      </div>

      {/* Summary */}
      <div className="glass-card mb-6 p-4">
        <p className="text-sm leading-relaxed text-[#e2e8f0]">
          {analysis?.summary}
        </p>
      </div>

      {/* Three-column grid: Strengths, Areas for Improvement, Recommendations */}
      <div className="mb-6 grid gap-4 lg:grid-cols-3">
        <AnalysisItem
          icon={<TrendingUp className="h-4 w-4" />}
          title="Strengths"
          items={analysis?.strengths ?? []}
          color="#22c55e"
          bgColor="bg-green-500/5"
          borderColor="border-green-500/20"
          emptyMessage="Complete a workout to see strengths"
        />
        <AnalysisItem
          icon={<Target className="h-4 w-4" />}
          title="Focus Areas"
          items={analysis?.areasForImprovement ?? []}
          color="#f59e0b"
          bgColor="bg-amber-500/5"
          borderColor="border-amber-500/20"
          emptyMessage="Complete a workout to see focus areas"
        />
        <AnalysisItem
          icon={<Lightbulb className="h-4 w-4" />}
          title="Recommendations"
          items={analysis?.recommendations ?? []}
          color="#3b82f6"
          bgColor="bg-blue-500/5"
          borderColor="border-blue-500/20"
          emptyMessage="Complete a workout to see recommendations"
        />
      </div>

      {/* Volume & Intensity Assessment */}
      <div className="mb-6 grid gap-4 sm:grid-cols-2">
        <div className="rounded-xl border border-white/10 bg-white/5 p-4">
          <div className="flex items-center gap-2 text-sm font-medium text-[#3b82f6]">
            <Dumbbell className="h-4 w-4" />
            <span>Volume Assessment</span>
          </div>
          <p className="mt-2 text-sm leading-relaxed text-[#e2e8f0]">
            {analysis?.volumeAssessment}
          </p>
        </div>
        <div className="rounded-xl border border-white/10 bg-white/5 p-4">
          <div className="flex items-center gap-2 text-sm font-medium text-[#eeff00]">
            <Zap className="h-4 w-4" />
            <span>Intensity Assessment</span>
          </div>
          <p className="mt-2 text-sm leading-relaxed text-[#e2e8f0]">
            {analysis?.intensityAssessment}
          </p>
        </div>
      </div>

      {/* Recovery Notes */}
      {analysis?.recoveryNotes && (
        <div className="rounded-xl border border-[#eeff00]/20 bg-[#eeff00]/5 p-4">
          <div className="flex items-center gap-2 text-sm font-medium text-[#eeff00]">
            <Target className="h-4 w-4" />
            <span>Recovery Notes</span>
          </div>
          <p className="mt-2 text-sm leading-relaxed text-[#e2e8f0]">
            {analysis?.recoveryNotes}
          </p>
        </div>
      )}
    </motion.div>
  );
}
