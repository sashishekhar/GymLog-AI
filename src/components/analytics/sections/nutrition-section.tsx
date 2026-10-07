"use client";

import dynamic from "next/dynamic";
import type { UseQueryResult } from "@tanstack/react-query";
import { Apple } from "lucide-react";

import {
  AnalyticsSection,
  MiniStat,
  MiniStatGrid,
} from "@/components/analytics/analytics-section";
import { Skeleton } from "@/components/ui/skeleton";
import { fmt, grouped } from "@/lib/analytics-format";
import { getNutritionInsights } from "@/lib/analytics-insights";
import type { NutritionPayload } from "@/lib/analytics-types";

const NutritionChart = dynamic(
  () => import("../nutrition-chart").then((m) => m.NutritionChart),
  { ssr: false, loading: () => <Skeleton className="h-64 rounded-2xl" /> },
);

export function NutritionSection({
  query,
  bodyweightKg,
}: {
  query: UseQueryResult<NutritionPayload>;
  /** Latest weigh-in, for protein per kg. */
  bodyweightKg: number | null;
}) {
  return (
    <AnalyticsSection
      id="nutrition"
      title="Nutrition"
      description="Daily calories and protein. Averages only count the days you logged."
      icon={Apple}
      query={query}
      isEmpty={(d) => d.loggedDays === 0}
      empty={{
        message: "No meals logged in this period.",
        href: "/nutrition",
        cta: "Log a meal",
      }}
      insights={(d) => getNutritionInsights(d, bodyweightKg)}
    >
      {(d) => (
        <>
          <MiniStatGrid>
            <MiniStat
              label="Calories"
              value={grouped(d.averages.calories)}
              hint="kcal / day"
            />
            <MiniStat
              label="Protein"
              value={`${fmt(d.averages.protein)} g`}
              hint={
                bodyweightKg
                  ? `${fmt(d.averages.protein / bodyweightKg)} g/kg`
                  : "per day"
              }
            />
            <MiniStat
              label="Carbs · Fat"
              value={`${Math.round(d.averages.carbs)} · ${Math.round(d.averages.fat)} g`}
              hint="per day"
            />
            <MiniStat
              label="Days logged"
              value={`${d.loggedDays}/${d.rangeDays}`}
            />
          </MiniStatGrid>
          <NutritionChart data={d} />
        </>
      )}
    </AnalyticsSection>
  );
}
