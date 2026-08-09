"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import PRs from "@/components/progress/PRs";
import { Exercise } from "@/generated/prisma/client";
import { GlassSelect } from "@/components/ui/glass-select";

const PRsPage = () => {
  const [selectedExercise, setSelectedExercise] = useState<string>("");

  const { data: exercises, isLoading } = useQuery<Exercise[]>({
    queryKey: ["exercises"],
    queryFn: async () => {
      const response = await fetch("/api/exercises");
      if (!response.ok) throw new Error("Failed to fetch exercises");
      return response.json();
    },
  });

  const selectedExerciseName = useMemo(() => {
    return (
      exercises?.find((ex) => ex.id === selectedExercise)?.name ??
      "Select an exercise"
    );
  }, [exercises, selectedExercise]);

  return (
    <main className="min-h-dvh bg-[#0a0c10] pb-28">
      <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
        <Link
          href="/progress"
          className="text-sm font-semibold text-[#EEFF00] transition hover:opacity-80"
        >
          ← Back to progress
        </Link>

        <div className="mt-4 mb-8">
          <p className="text-xs font-semibold tracking-widest text-[#EEFF00] uppercase">
            Phase 5
          </p>
          <h1 className="font-heading mt-2 text-3xl font-bold tracking-tight text-white sm:text-4xl">
            Personal records
          </h1>
          <p className="mt-2 text-sm text-[#94a3b8]">
            Review your strongest lifts and track how your rep targets evolve
            over time.
          </p>
        </div>

        <div className="glass-card mb-8 p-6">
          <div className="grid gap-6 lg:grid-cols-[1.3fr_0.7fr]">
            <div>
              <p className="mb-2 text-xs font-semibold tracking-widest text-[#EEFF00] uppercase">
                EXERCISE
              </p>
              <h2 className="font-heading text-xl font-bold tracking-tight text-white">
                Choose an exercise
              </h2>
              <p className="mt-1 text-sm text-[#94a3b8]">
                Pick a movement to view your recorded maxes and rep-based PRs.
              </p>
              <label
                htmlFor="exercise"
                className="mt-4 block text-sm font-medium text-white"
              >
                Exercise
                <GlassSelect
                  value={selectedExercise}
                  onChange={setSelectedExercise}
                  placeholder="-- Select an exercise --"
                  options={(exercises ?? []).map((exercise) => ({
                    value: exercise.id,
                    label: exercise.name,
                  }))}
                  className="mt-2"
                />
              </label>
            </div>

            <div className="rounded-2xl border border-white/10 bg-white/5 p-5">
              <p className="text-xs font-semibold tracking-widest text-[#EEFF00] uppercase">
                CURRENT SELECTION
              </p>
              <p className="font-heading mt-2 text-lg font-bold text-white">
                {selectedExerciseName}
              </p>
              <p className="mt-2 text-sm leading-6 text-[#94a3b8]">
                {selectedExercise
                  ? "Your saved PR history for this movement will appear below."
                  : "Choose a movement to unlock your personal record breakdown."}
              </p>
            </div>
          </div>
        </div>

        {isLoading ? (
          <div className="glass-card p-6 text-sm text-[#94a3b8]">
            Loading exercises...
          </div>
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
