"use client";

import dynamic from "next/dynamic";
import type { UseQueryResult } from "@tanstack/react-query";
import { Dumbbell } from "lucide-react";

import {
  AnalyticsSection,
  MiniStat,
  MiniStatGrid,
} from "@/components/analytics/analytics-section";
import { Skeleton } from "@/components/ui/skeleton";
import { compact, grouped } from "@/lib/analytics-format";
import { getVolumeInsight } from "@/lib/analytics-insights";
import type { VolumePayload } from "@/lib/analytics-types";

const VolumeTrendChart = dynamic(
  () => import("../volume-trend-chart").then((m) => m.VolumeTrendChart),
  { ssr: false, loading: () => <Skeleton className="h-64 rounded-2xl" /> },
);

export function VolumeSection({
  query,
}: {
  query: UseQueryResult<VolumePayload>;
}) {
  return (
    <AnalyticsSection
      id="volume"
      title="Training volume"
      description="Total weight lifted (kg × reps) in working sets. Warm-ups aren't counted."
      icon={Dumbbell}
      query={query}
      isEmpty={(d) => d.completedSessions === 0}
      empty={{
        message: "No completed workouts in this period.",
        href: "/workouts",
        cta: "Start a workout",
      }}
      insights={(d) => [getVolumeInsight(d)]}
    >
      {(d) => {
        const active = d.series.filter((p) => p.sessions > 0);
        return (
          <>
            <MiniStatGrid>
              <MiniStat
                label="Total"
                value={`${compact(d.totalVolume)} kg`}
                hint={`${grouped(d.totalVolume)} kg`}
              />
              <MiniStat label="Workouts" value={d.completedSessions} />
              <MiniStat label="Working sets" value={grouped(d.totalSets)} />
              <MiniStat
                label="Per workout"
                value={`${compact(d.totalVolume / d.completedSessions)} kg`}
                hint={
                  active.length > 0
                    ? `${compact(d.totalVolume / active.length)} kg per active ${d.bucket}`
                    : undefined
                }
              />
            </MiniStatGrid>
            <VolumeTrendChart data={d} />
            {d.series.some((p) => p.key === d.currentKey) && (
              <p className="-mt-2 text-xs text-[#94a3b8]">
                The faded bar is the current {d.bucket}, still in progress.
              </p>
            )}
          </>
        );
      }}
    </AnalyticsSection>
  );
}
