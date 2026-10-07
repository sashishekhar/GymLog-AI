"use client";

import type { UseQueryResult } from "@tanstack/react-query";
import { Activity } from "lucide-react";

import {
  AnalyticsSection,
  MiniStat,
  MiniStatGrid,
} from "@/components/analytics/analytics-section";
import { MuscleGroupChart } from "@/components/analytics/muscle-group-chart";
import { fmt } from "@/lib/analytics-format";
import { getMuscleBalanceInsights } from "@/lib/analytics-insights";
import type { MuscleGroupsPayload } from "@/lib/analytics-types";

export function MuscleBalanceSection({
  query,
}: {
  query: UseQueryResult<MuscleGroupsPayload>;
}) {
  return (
    <AnalyticsSection
      id="muscle-balance"
      title="Muscle balance"
      description="Working sets per muscle group. The main muscle gets 1 set, helper muscles get ½."
      icon={Activity}
      query={query}
      isEmpty={(d) => d.totalSets === 0}
      empty={{
        message: "No working sets in this period.",
        href: "/workouts",
        cta: "Start a workout",
      }}
      insights={getMuscleBalanceInsights}
    >
      {(d) => (
        <>
          <MiniStatGrid>
            <MiniStat label="Groups trained" value={d.muscleGroups.length} />
            <MiniStat
              label="Sets / week"
              value={fmt(d.totalSets / d.weeks)}
              hint="all groups"
            />
            <MiniStat
              label="Most trained"
              value={d.muscleGroups[0].name}
              hint={`${d.muscleGroups[0].percentage}% of sets`}
            />
            <MiniStat
              label="Least trained"
              value={d.muscleGroups[d.muscleGroups.length - 1].name}
              hint={`${d.muscleGroups[d.muscleGroups.length - 1].percentage}% of sets`}
            />
          </MiniStatGrid>
          <MuscleGroupChart data={d} />
        </>
      )}
    </AnalyticsSection>
  );
}
