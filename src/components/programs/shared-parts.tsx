"use client";

import Link from "next/link";

import {
  DemoThumb,
  useExerciseInfo,
} from "@/components/exercises/exercise-info";
import { PillBadge } from "@/components/ui/pill-badge";
import { Skeleton } from "@/components/ui/skeleton";
import { formatPrescription } from "@/lib/programs";

/** Pieces shared by the workout and routine share pages. */

export interface SharedExercise {
  name: string;
  primaryMuscleGroup: string;
  equipment: string | null;
  demoKey?: string | null;
  videoUrl?: string | null;
  custom: boolean;
  targetSets: number | null;
  targetRepsMin: number | null;
  targetRepsMax: number | null;
  targetRpe: number | null;
  targetPercent1RM: number | null;
  notes: string | null;
}

export function SharedExerciseList({
  exercises,
}: {
  exercises: SharedExercise[];
}) {
  const showExerciseInfo = useExerciseInfo();
  return (
    <ul className="space-y-2">
      {exercises.map((exercise, index) => (
        <li
          key={`${exercise.name}-${index}`}
          className="rounded-xl bg-white/5 px-4 py-3 text-sm"
        >
          <div className="flex items-center justify-between gap-3">
            <button
              type="button"
              onClick={() => showExerciseInfo(exercise)}
              className="flex min-w-0 cursor-pointer items-center gap-2.5 text-left font-semibold text-white transition hover:text-[#eeff00]"
            >
              <DemoThumb exercise={exercise} className="size-8" />
              <span className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1">
                <span className="min-w-0 break-words">{exercise.name}</span>
                {exercise.custom ? <PillBadge>Custom</PillBadge> : null}
              </span>
            </button>
            <span className="shrink-0 text-xs text-[#94a3b8] tabular-nums">
              {formatPrescription({
                sets: exercise.targetSets,
                reps: [exercise.targetRepsMin, exercise.targetRepsMax],
                rpe: exercise.targetRpe,
                percent1RM: exercise.targetPercent1RM,
              })}
            </span>
          </div>
          {/* Indented to line up with the name, past the 32px photo. */}
          <p className="mt-0.5 pl-[2.625rem] text-xs text-[#94a3b8]">
            {exercise.primaryMuscleGroup}
            {exercise.equipment ? ` · ${exercise.equipment}` : ""}
          </p>
          {exercise.notes ? (
            <p className="mt-1 pl-[2.625rem] text-xs break-words text-[#cbd5e1]">
              {exercise.notes}
            </p>
          ) : null}
        </li>
      ))}
    </ul>
  );
}

export function SharedSkeleton() {
  return (
    <div aria-busy className="space-y-3">
      <Skeleton className="h-3 w-28" />
      <Skeleton className="h-7 w-2/3" />
      <Skeleton className="h-4 w-1/2" />
      {Array.from({ length: 5 }, (_, i) => (
        <Skeleton key={i} className="h-11 w-full" />
      ))}
    </div>
  );
}

export function SharedLinkError({
  gone,
  noun,
  onRetry,
}: {
  gone: boolean;
  noun: "workout" | "routine";
  onRetry: () => void;
}) {
  return (
    <div className="text-center">
      <h1 className="font-heading text-xl font-bold text-white">
        {gone ? "This link doesn't work any more" : "Couldn't open this link"}
      </h1>
      <p className="mt-2 text-sm text-[#94a3b8]">
        {gone
          ? `The owner turned sharing off or deleted the ${noun}. Ask them for a new link.`
          : "Check your connection and try again."}
      </p>
      <div className="mt-5 flex justify-center gap-3">
        {gone ? (
          <Link
            href="/workouts/programs"
            className="glass-button-lime px-4 py-2 text-sm"
          >
            Browse programs
          </Link>
        ) : (
          <button
            type="button"
            onClick={() => onRetry()}
            className="glass-button-lime cursor-pointer px-4 py-2 text-sm"
          >
            Try again
          </button>
        )}
      </div>
    </div>
  );
}

/** "2 custom exercises will be added to your exercise library." */
export function customExercisesNote(count: number): string | null {
  if (count === 0) return null;
  return `${count === 1 ? "1 custom exercise" : `${count} custom exercises`} will be added to your exercise library.`;
}
