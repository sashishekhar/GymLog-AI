
'use client';

import React, { useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';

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
    queryKey: ['prs', exerciseId],
    queryFn: async () => {
      const response = await fetch(`/api/progress/prs/${exerciseId}`);
      if (!response.ok) {
        throw new Error('Failed to fetch PRs');
      }
      return response.json();
    },
  });

  const bestRecord = useMemo(() => {
    if (!prs?.length) {
      return null;
    }

    return prs.reduce((best, pr) => {
      const weight = Number(pr._max.weightKg ?? 0);
      return weight > best.weight ? { reps: pr.reps, weight } : best;
    }, { reps: prs[0].reps, weight: Number(prs[0]._max.weightKg ?? 0) });
  }, [prs]);

  return (
    <section className="rounded-2xl border border-border/70 bg-card p-5 shadow-sm">
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-xl font-semibold">PR breakdown</h3>
          <p className="mt-1 text-sm text-muted-foreground">
            Compare your strongest rep targets for this movement.
          </p>
        </div>
        {bestRecord ? (
          <div className="rounded-xl border border-border/70 bg-muted/20 px-4 py-3">
            <p className="text-xs font-medium uppercase tracking-[0.24em] text-muted-foreground">Best record</p>
            <p className="mt-1 text-lg font-semibold">{bestRecord.weight.toFixed(0)} kg</p>
            <p className="text-sm text-muted-foreground">at {bestRecord.reps} reps</p>
          </div>
        ) : null}
      </div>

      {isLoading ? (
        <div className="rounded-xl border border-border/70 bg-muted/20 p-4 text-sm text-muted-foreground">
          Loading PRs...
        </div>
      ) : prs?.length ? (
        <div className="overflow-hidden rounded-xl border border-border/70">
          <table className="min-w-full divide-y divide-border/70">
            <thead className="bg-muted/20">
              <tr>
                <th scope="col" className="px-5 py-3 text-left text-xs font-medium uppercase tracking-[0.24em] text-muted-foreground">
                  Reps
                </th>
                <th scope="col" className="px-5 py-3 text-left text-xs font-medium uppercase tracking-[0.24em] text-muted-foreground">
                  Weight (kg)
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border/70 bg-background">
              {prs.map((pr) => (
                <tr key={`${pr.reps}-${pr._max.weightKg ?? 'none'}`}>
                  <td className="px-5 py-4 text-sm font-medium text-foreground">{pr.reps}</td>
                  <td className="px-5 py-4 text-sm text-muted-foreground">{Number(pr._max.weightKg ?? 0).toFixed(0)} kg</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="rounded-xl border border-dashed border-border/70 p-6 text-sm text-muted-foreground">
          No personal records have been logged for this exercise yet.
        </div>
      )}
    </section>
  );
};

export default PRs;
