'use client';

import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import { useQuery } from '@tanstack/react-query';
import PRs from '@/components/progress/PRs';
import { Exercise } from '@/generated/prisma/client';

const PRsPage = () => {
  const [selectedExercise, setSelectedExercise] = useState<string>('');

  const { data: exercises, isLoading } = useQuery<Exercise[]>({
    queryKey: ['exercises'],
    queryFn: async () => {
      const response = await fetch('/api/exercises');
      if (!response.ok) throw new Error('Failed to fetch exercises');
      return response.json();
    },
  });

  const selectedExerciseName = useMemo(() => {
    return exercises?.find((ex) => ex.id === selectedExercise)?.name ?? 'Select an exercise';
  }, [exercises, selectedExercise]);

  return (
    <main className="min-h-dvh bg-[#0a0c10] pb-28">
      <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
        <Link href="/progress" className="text-sm font-semibold text-[#EEFF00] transition hover:opacity-80">
          ← Back to progress
        </Link>

        <div className="mb-8 mt-4">
          <p className="text-xs font-semibold uppercase tracking-widest text-[#EEFF00]">Phase 5</p>
          <h1 className="mt-2 text-3xl font-bold tracking-tight text-white font-heading sm:text-4xl">Personal records</h1>
          <p className="mt-2 text-sm text-[#94a3b8]">Review your strongest lifts and track how your rep targets evolve over time.</p>
        </div>

        <div className="glass-card p-6 mb-8">
          <div className="grid gap-6 lg:grid-cols-[1.3fr_0.7fr]">
            <div>
              <p className="text-xs font-semibold uppercase tracking-widest text-[#EEFF00] mb-2">EXERCISE</p>
              <h2 className="text-xl font-bold tracking-tight text-white font-heading">Choose an exercise</h2>
              <p className="mt-1 text-sm text-[#94a3b8]">Pick a movement to view your recorded maxes and rep-based PRs.</p>
              <label htmlFor="exercise" className="mt-4 block text-sm font-medium text-white">
                Exercise
                <select
                  id="exercise"
                  value={selectedExercise}
                  onChange={(e) => setSelectedExercise(e.target.value)}
                  className="mt-2 w-full rounded-xl border border-white/10 bg-[#131921]/60 backdrop-blur-md px-4 py-3 text-sm text-white outline-none transition focus:border-[#EEFF00]"
                >
                  <option value="">-- Select an exercise --</option>
                  {exercises?.map((exercise) => (
                    <option key={exercise.id} value={exercise.id}>{exercise.name}</option>
                  ))}
                </select>
              </label>
            </div>

            <div className="rounded-2xl border border-white/10 bg-white/5 p-5">
              <p className="text-xs font-semibold uppercase tracking-widest text-[#EEFF00]">CURRENT SELECTION</p>
              <p className="mt-2 text-lg font-bold text-white font-heading">{selectedExerciseName}</p>
              <p className="mt-2 text-sm leading-6 text-[#94a3b8]">
                {selectedExercise
                  ? 'Your saved PR history for this movement will appear below.'
                  : 'Choose a movement to unlock your personal record breakdown.'}
              </p>
            </div>
          </div>
        </div>

        {isLoading ? (
          <div className="glass-card p-6 text-sm text-[#94a3b8]">Loading exercises...</div>
        ) : selectedExercise ? (
          <PRs exerciseId={selectedExercise} />
        ) : (
          <div className="glass-card p-8 text-center text-sm text-[#94a3b8]">
            Select an exercise to view the latest personal records.
          </div>
        )}
      </div>
    </main>
  );
};

export default PRsPage;