import { NextResponse } from "next/server";

import { db } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";
import { withApi } from "@/lib/api-helpers";

function getStartDate(range: string): Date {
  const now = new Date();
  switch (range) {
    case "7d":
      now.setDate(now.getDate() - 7);
      break;
    case "30d":
      now.setDate(now.getDate() - 30);
      break;
    case "90d":
      now.setDate(now.getDate() - 90);
      break;
    case "1y":
      now.setFullYear(now.getFullYear() - 1);
      break;
    case "all":
    default:
      return new Date(0);
  }
  return now;
}

function estimate1RM(weightKg: number, reps: number): number {
  if (reps <= 1) return weightKg;
  return weightKg * (1 + reps / 30);
}

export const GET = withApi(async (request) => {
  const user = await getCurrentUser();
  const { searchParams } = new URL(request.url);
  const range = searchParams.get("range") ?? "30d";
  const exerciseId = searchParams.get("exerciseId");

  const startDate = getStartDate(range);

  const sessions = await db.workoutSession.findMany({
    where: {
      userId: user.id,
      OR: [
        { startedAt: { gte: startDate } },
        { completedAt: { gte: startDate } },
      ],
    },
    include: {
      workoutExercises: {
        include: {
          exercise: true,
          sets: true,
        },
      },
    },
    orderBy: { startedAt: "asc" },
    take: 500,
  });

  interface PREntry {
    date: string;
    exercise: string;
    exerciseId: string;
    weight: number;
    reps: number;
    volume: number;
    estimated1RM: number;
  }

  const prMap = new Map<
    string,
    { volume: number; estimated1RM: number; entry: PREntry }
  >();

  sessions.forEach((session) => {
    const completedAt = session.completedAt ?? session.startedAt;
    session.workoutExercises.forEach((workoutExercise) => {
      const exercise = workoutExercise.exercise;
      if (!exercise) return;
      if (exerciseId && exercise.id !== exerciseId) return;

      workoutExercise.sets.forEach((set) => {
        if (set.weightKg == null || set.reps == null) return;
        if (set.isWarmup) return;

        const weight = Number(set.weightKg);
        const reps = set.reps;
        const volume = weight * reps;
        const est1RM = estimate1RM(weight, reps);

        const key = exercise.id;
        const existing = prMap.get(key);

        if (!existing || volume > existing.volume) {
          prMap.set(key, {
            volume,
            estimated1RM: est1RM,
            entry: {
              date: completedAt.toISOString(),
              exercise: exercise.name,
              exerciseId: exercise.id,
              weight,
              reps,
              volume,
              estimated1RM: est1RM,
            },
          });
        }
      });
    });
  });

  const timeline = Array.from(prMap.values())
    .map((v) => v.entry)
    .sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime());

  const exercisesWithPRs = new Set(timeline.map((t) => t.exerciseId)).size;

  return NextResponse.json({
    timeline,
    totalPRs: timeline.length,
    exercisesWithPRs,
  });
});
