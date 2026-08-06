"use client";

import React, { useMemo } from "react";
import { useQuery } from "@tanstack/react-query";

interface PR {
  reps: number;
  _max: {
    weightKg: number | string | null;
  };
}

interface PRsProps {
  exerciseId: string;
}

const PRs: React.FC<PRsProps> = ({ exerciseId }) => {
  const { data: prs, isLoading } = useQuery<PR[]>({
    queryKey: ["prs", exerciseId],
    queryFn: async () => {
      const response = await fetch(`/api/progress/prs/${exerciseId}`);
      if (!response.ok) {
        throw new Error("Failed to fetch PRs");
      }
      return response.json();
    },
  });

  const bestRecord = useMemo(() => {
    if (!prs?.length) {
      return null;
    }

    return prs.reduce(
      (best, pr) => {
        const weight = Number(pr._max.weightKg ?? 0);
        return weight > best.weight ? { reps: pr.reps, weight } : best;
      },
      { reps: prs[0].reps, weight: Number(prs[0]._max.weightKg ?? 0) },
    );
  }, [prs]);

  return (
    <section className="glass-card p-6">
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="font-heading text-xl font-bold tracking-tight text-white">
            PR breakdown
          </h3>
          <p className="mt-1 text-sm text-[#94a3b8]">
            Compare your strongest rep targets for this movement.
          </p>
        </div>
        {bestRecord ? (
          <div className="rounded-xl border border-[#eeff00]/20 bg-[#eeff00]/10 px-4 py-3">
            <p className="text-xs font-medium tracking-[0.24em] text-[#eeff00] uppercase">
              Best record
            </p>
            <p className="font-heading mt-1 text-lg font-bold text-white">
              {bestRecord.weight.toFixed(0)} kg
            </p>
            <p className="text-sm text-[#94a3b8]">at {bestRecord.reps} reps</p>
          </div>
        ) : null}
      </div>

      {isLoading ? (
        <div className="rounded-xl border border-white/10 bg-white/5 p-4 text-sm text-[#94a3b8]">
          Loading PRs...
        </div>
      ) : prs?.length ? (
        <div className="overflow-hidden rounded-xl border border-white/10">
          <table className="min-w-full divide-y divide-white/10">
            <thead className="bg-white/5">
              <tr>
                <th
                  scope="col"
                  className="px-5 py-3 text-left text-xs font-semibold tracking-[0.24em] text-[#94a3b8] uppercase"
                >
                  Reps
                </th>
                <th
                  scope="col"
                  className="px-5 py-3 text-left text-xs font-semibold tracking-[0.24em] text-[#94a3b8] uppercase"
                >
                  Weight (kg)
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/10">
              {prs.map((pr) => (
                <tr key={`${pr.reps}-${pr._max.weightKg ?? "none"}`}>
                  <td className="px-5 py-4 text-sm font-medium text-white">
                    {pr.reps}
                  </td>
                  <td className="px-5 py-4 text-sm text-[#94a3b8]">
                    {Number(pr._max.weightKg ?? 0).toFixed(0)} kg
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="rounded-xl border border-dashed border-white/10 p-6 text-sm text-[#94a3b8]">
          No personal records have been logged for this exercise yet.
        </div>
      )}
    </section>
  );
};

export default PRs;
