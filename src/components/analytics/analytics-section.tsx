"use client";

import Link from "next/link";
import type { UseQueryResult } from "@tanstack/react-query";
import type { LucideIcon } from "lucide-react";

import { Skeleton } from "@/components/ui/skeleton";
import { InsightList } from "@/components/analytics/insight-list";
import { cn } from "@/lib/utils";
import type { Insight } from "@/lib/analytics-types";

interface SectionProps<T> {
  id: string;
  title: string;
  description: string;
  icon: LucideIcon;
  query: UseQueryResult<T>;
  /** Decides whether the loaded data has anything worth charting. */
  isEmpty: (data: T) => boolean;
  empty: { message: string; href: string; cta: string };
  insights: (data: T) => Insight[];
  children: (data: T) => React.ReactNode;
  /** Optional control rendered in the header (e.g. an exercise picker). */
  headerAction?: (data: T) => React.ReactNode;
}

/**
 * The shared shell for every analytics section, in the same glass-card style
 * as the rest of the app. It owns the loading, error and empty states so each
 * section only has to describe its chart, and so one failing endpoint shows
 * a retry here instead of breaking the whole page.
 */
export function AnalyticsSection<T>({
  id,
  title,
  description,
  icon: Icon,
  query,
  isEmpty,
  empty,
  insights,
  children,
  headerAction,
}: SectionProps<T>) {
  const { data, isPending, isError, isFetching, refetch } = query;
  // Background refetch after a range switch: keep the old chart, dim it.
  const isRefreshing = isFetching && !isPending;

  return (
    <section aria-labelledby={`${id}-title`} className="glass-card p-5 sm:p-6">
      <div className="mb-5 flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="flex items-start gap-3">
          <div className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-[#eeff00]/10">
            <Icon className="h-5 w-5 text-[#eeff00]" aria-hidden />
          </div>
          <div>
            <h2
              id={`${id}-title`}
              className="font-heading text-xl font-bold tracking-tight text-white"
            >
              {title}
            </h2>
            <p className="mt-1 text-sm text-[#94a3b8]">{description}</p>
          </div>
        </div>
        {data !== undefined && !isEmpty(data) && headerAction?.(data)}
      </div>

      {isPending ? (
        <div
          className="space-y-4"
          aria-busy="true"
          aria-label={`Loading ${title}`}
        >
          {/* Same grid as MiniStatGrid, so nothing jumps when data lands. */}
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            {[0, 1, 2, 3].map((i) => (
              <Skeleton key={i} className="h-[5.75rem] rounded-2xl" />
            ))}
          </div>
          <Skeleton className="h-56 rounded-2xl" />
        </div>
      ) : isError && data === undefined ? (
        <div className="flex flex-col items-start gap-3 rounded-xl border border-red-500/30 bg-red-500/10 p-4 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-sm text-red-400">
            Couldn&apos;t load {title.toLowerCase()}.
          </p>
          <button
            type="button"
            onClick={() => void refetch()}
            className="cursor-pointer rounded-xl border border-white/10 bg-white/5 px-4 py-2 text-sm font-semibold text-white transition hover:border-white/20"
          >
            Try again
          </button>
        </div>
      ) : data === undefined || isEmpty(data) ? (
        <div className="rounded-2xl border border-dashed border-white/10 p-6 text-center">
          <p className="text-sm text-[#94a3b8]">{empty.message}</p>
          <Link
            href={empty.href}
            className="glass-button-lime mt-4 inline-flex items-center gap-2 rounded-xl px-4 py-2 text-sm"
          >
            {empty.cta}
          </Link>
        </div>
      ) : (
        <div
          className={cn(
            "space-y-5 transition-opacity",
            isRefreshing && "opacity-60",
          )}
          aria-busy={isRefreshing}
        >
          {children(data)}
          <div>
            <h3 className="mb-2 text-xs font-semibold tracking-wider text-[#94a3b8] uppercase">
              What this means
            </h3>
            <InsightList insights={insights(data)} />
          </div>
        </div>
      )}
    </section>
  );
}

/** Compact stat tile used inside sections (the page-level KPIs use GlassStat). */
export function MiniStat({
  label,
  value,
  hint,
}: {
  label: string;
  value: React.ReactNode;
  hint?: React.ReactNode;
}) {
  return (
    <div className="rounded-2xl border border-white/10 bg-white/5 p-4">
      <p className="text-xs font-semibold tracking-wider text-[#94a3b8] uppercase">
        {label}
      </p>
      <p className="font-heading mt-1.5 text-xl font-bold tracking-tight text-white">
        {value}
      </p>
      {hint && <p className="mt-0.5 text-xs text-[#94a3b8]">{hint}</p>}
    </div>
  );
}

export function MiniStatGrid({ children }: { children: React.ReactNode }) {
  return (
    <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">{children}</div>
  );
}
