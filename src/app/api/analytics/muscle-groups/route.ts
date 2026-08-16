import { NextResponse } from "next/server";

import { db } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";
import { getSessionVolume } from "@/lib/training";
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

const CHART_PALETTE = [
  "#eeff00",
  "#38bdf8",
  "#f472b6",
  "#a78bfa",
  "#fb923c",
  "#22d3ee",
  "#f87171",
  "#4ade80",
];

export const GET = withApi(async (request) => {
  const user = await getCurrentUser();
  const { searchParams } = new URL(request.url);
  const range = searchParams.get("range") ?? "30d";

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
    orderBy: { startedAt: "desc" },
    take: 500,
  });

  const muscleGroupVolume = new Map<string, number>();

  sessions.forEach((session) => {
    session.workoutExercises.forEach((workoutExercise) => {
      const exercise = workoutExercise.exercise;
      if (!exercise) return;

      const primary = exercise.primaryMuscleGroup;
      const secondary = exercise.secondaryMuscles ?? [];
      const allMuscles = [primary, ...secondary];
      const setVolume =
        getSessionVolume(session) /
        Math.max(1, session.workoutExercises.length);

      allMuscles.forEach((muscle, index) => {
        const weight = index === 0 ? 0.6 : 0.4 / Math.max(1, secondary.length);
        muscleGroupVolume.set(
          muscle,
          (muscleGroupVolume.get(muscle) ?? 0) + setVolume * weight,
        );
      });
    });
  });

  const totalVolume = Array.from(muscleGroupVolume.values()).reduce(
    (a, b) => a + b,
    0,
  );

  const muscleGroups = Array.from(muscleGroupVolume.entries())
    .sort(([, a], [, b]) => b - a)
    .map(([name, volume], index) => ({
      name,
      volume: Math.round(volume),
      percentage:
        totalVolume > 0 ? Math.round((volume / totalVolume) * 100) : 0,
      color: CHART_PALETTE[index % CHART_PALETTE.length],
    }));

  return NextResponse.json({
    muscleGroups,
    totalVolume: Math.round(totalVolume),
  });
});
