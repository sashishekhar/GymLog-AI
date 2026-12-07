"use client";

import dynamic from "next/dynamic";
import type { UseQueryResult } from "@tanstack/react-query";
import { Scale } from "lucide-react";

import {
  AnalyticsSection,
  MiniStat,
  MiniStatGrid,
} from "@/components/analytics/analytics-section";
import { Skeleton } from "@/components/ui/skeleton";
import { fmt, shortDate, signed } from "@/lib/analytics-format";
import {
  getBodyInsights,
  getMeasurementChanges,
} from "@/lib/analytics-insights";
import type { BodyCompositionPayload } from "@/lib/analytics-types";

const BodyCompositionChart = dynamic(
  () => import("../body-composition-chart").then((m) => m.BodyCompositionChart),
  { ssr: false, loading: () => <Skeleton className="h-56 rounded-2xl" /> },
);

export function BodySection({
  query,
}: {
  query: UseQueryResult<BodyCompositionPayload>;
}) {
  return (
    <AnalyticsSection
      id="body"
      title="Body composition"
      description="Your bodyweight trend and how your measurements changed."
      icon={Scale}
      query={query}
      isEmpty={(d) => d.weight.length === 0 && d.measurements.length === 0}
      empty={{
        message: "No weigh-ins or measurements in this period.",
        href: "/progress",
        cta: "Log your weight",
      }}
      insights={getBodyInsights}
    >
      {(d) => {
        const first = d.weight[0];
        const last = d.weight[d.weight.length - 1];
        const changes = getMeasurementChanges(d);
        return (
          <>
            {d.weight.length > 0 && (
              <MiniStatGrid>
                <MiniStat
                  label="Latest"
                  value={`${fmt(last.weightKg)} kg`}
                  hint={shortDate(last.loggedAt)}
                />
                <MiniStat
                  label="Change"
                  value={
                    d.weight.length >= 2
                      ? `${signed(last.weightKg - first.weightKg)} kg`
                      : "—"
                  }
                  hint={
                    d.weight.length >= 2
                      ? `since ${shortDate(first.loggedAt)}`
                      : "Needs 2 weigh-ins"
                  }
                />
                <MiniStat
                  label="Lowest"
                  value={`${fmt(Math.min(...d.weight.map((w) => w.weightKg)))} kg`}
                />
                <MiniStat label="Weigh-ins" value={d.weight.length} />
              </MiniStatGrid>
            )}

            {d.weight.length >= 2 && <BodyCompositionChart weight={d.weight} />}

            {changes.length > 0 && (
              <div className="overflow-x-auto rounded-xl border border-white/10 bg-white/5">
                <table className="w-full text-sm">
                  <caption className="sr-only">
                    Body measurements, first and latest
                  </caption>
                  <thead>
                    <tr className="text-left text-xs tracking-wider text-[#94a3b8] uppercase">
                      <th
                        scope="col"
                        className="px-3 py-2.5 font-semibold sm:px-4"
                      >
                        Area (cm)
                      </th>
                      <th
                        scope="col"
                        className="px-3 py-2.5 text-right font-semibold sm:px-4"
                      >
                        First
                      </th>
                      <th
                        scope="col"
                        className="px-3 py-2.5 text-right font-semibold sm:px-4"
                      >
                        Latest
                      </th>
                      <th
                        scope="col"
                        className="px-3 py-2.5 text-right font-semibold sm:px-4"
                      >
                        Change
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/5">
                    {changes.map((c) => (
                      <tr key={c.field}>
                        <th
                          scope="row"
                          className="px-3 py-2.5 text-left font-semibold text-white sm:px-4"
                        >
                          {c.label}
                        </th>
                        <td className="px-3 py-2.5 text-right whitespace-nowrap text-[#94a3b8] tabular-nums sm:px-4">
                          {fmt(c.first)}
                        </td>
                        <td className="px-3 py-2.5 text-right whitespace-nowrap text-white tabular-nums sm:px-4">
                          {fmt(c.latest)}
                        </td>
                        <td className="px-3 py-2.5 text-right font-semibold whitespace-nowrap text-white tabular-nums sm:px-4">
                          {signed(c.delta)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </>
        );
      }}
    </AnalyticsSection>
  );
}
