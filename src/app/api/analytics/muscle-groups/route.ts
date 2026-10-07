import { NextResponse } from "next/server";

import { db } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";
import { withApi } from "@/lib/api-helpers";
import { isWorkingSet } from "@/lib/training";
import { daysInRange, parseAnalyticsParams } from "@/lib/analytics-time";
import {
  ANALYTICS_ROW_LIMIT,
  completedSessionsWhere,
  sessionDate,
} from "@/lib/analytics-server";
import type { MuscleGroupsPayload } from "@/lib/analytics-types";

/** Credit per working set: full for the primary mover, half for helpers. */
const PRIMARY_CREDIT = 1;
const SECONDARY_CREDIT = 0.5;

/** "  upper back " / "Upper Back" / "UPPER BACK" → "Upper Back". */
function normalizeMuscle(name: string): string {
  return name
    .trim()
    .replace(/\s+/g, " ")
    .toLowerCase()
    .replace(/\b\w/g, (c) => c.toUpperCase());
}

export const GET = withApi(async (request) => {
  const user = await getCurrentUser();
  const { tz, now, start } = parseAnalyticsParams(request);

  const sessions = await db.workoutSession.findMany({
    where: completedSessionsWhere(user.id, start),
    select: {
      completedAt: true,
      startedAt: true,
      workoutExercises: {
        select: {
          exercise: {
            select: { primaryMuscleGroup: true, secondaryMuscles: true },
          },
          sets: {
            select: {
              weightKg: true,
              reps: true,
              durationSeconds: true,
              isWarmup: true,
            },
          },
        },
      },
    },
    orderBy: { startedAt: "desc" },
    take: ANALYTICS_ROW_LIMIT,
  });

  // Working SETS, not kg×reps: volume-load ignores bodyweight work entirely
  // (pull-ups log no weight) and over-weights heavy lower-body lifts, which
  // made the old chart call every back day "under-trained".
  const setsByMuscle = new Map<string, number>();
  const credit = (muscle: string, amount: number) => {
    const name = normalizeMuscle(muscle);
    if (!name) return;
    setsByMuscle.set(name, (setsByMuscle.get(name) ?? 0) + amount);
  };

  for (const session of sessions) {
    for (const we of session.workoutExercises) {
      const workingSets = we.sets.filter(isWorkingSet).length;
      if (workingSets === 0) continue;
      credit(we.exercise.primaryMuscleGroup, workingSets * PRIMARY_CREDIT);
      for (const secondary of we.exercise.secondaryMuscles ?? []) {
        credit(secondary, workingSets * SECONDARY_CREDIT);
      }
    }
  }

  const totalSets = Array.from(setsByMuscle.values()).reduce(
    (a, b) => a + b,
    0,
  );
  const earliest = sessions.length
    ? sessionDate(sessions[sessions.length - 1])
    : now;
  const weeks = Math.max(1, daysInRange(start ?? earliest, now, tz) / 7);

  const muscleGroups = Array.from(setsByMuscle.entries())
    .sort(([, a], [, b]) => b - a)
    .map(([name, sets]) => ({
      name,
      sets: Math.round(sets * 10) / 10,
      percentage: totalSets > 0 ? Math.round((sets / totalSets) * 100) : 0,
      setsPerWeek: Math.round((sets / weeks) * 10) / 10,
    }));

  return NextResponse.json({
    muscleGroups,
    totalSets: Math.round(totalSets * 10) / 10,
    weeks: Math.round(weeks * 10) / 10,
  } satisfies MuscleGroupsPayload);
});
