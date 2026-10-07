import { NextResponse } from "next/server";

import { db } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";
import { withApi } from "@/lib/api-helpers";
import { estimate1RM, toNumber } from "@/lib/training";
import { parseAnalyticsParams } from "@/lib/analytics-time";
import {
  ANALYTICS_ROW_LIMIT,
  completedSessionsWhere,
  sessionDate,
} from "@/lib/analytics-server";
import type {
  ExerciseProgress,
  PrEvent,
  PrsPayload,
} from "@/lib/analytics-types";

const RECENT_PR_LIMIT = 8;
/** Ignore e1RM "improvements" smaller than this — rounding noise, not a PR. */
const PR_EPSILON_KG = 0.25;

const round1 = (n: number) => Math.round(n * 10) / 10;

export const GET = withApi(async (request) => {
  const user = await getCurrentUser();
  const { start } = parseAnalyticsParams(request);

  // A PR is "better than every session BEFORE it", so the history query is
  // deliberately NOT limited to the range — only the reporting is. The old
  // route called the best set of each exercise *within the range* a PR, so
  // every exercise you trained counted as one.
  const sessions = await db.workoutSession.findMany({
    where: completedSessionsWhere(user.id, null),
    select: {
      completedAt: true,
      startedAt: true,
      workoutExercises: {
        select: {
          exercise: { select: { id: true, name: true } },
          sets: { select: { weightKg: true, reps: true, isWarmup: true } },
        },
      },
    },
    orderBy: { startedAt: "desc" },
    take: ANALYTICS_ROW_LIMIT,
  });

  sessions.sort((a, b) => sessionDate(a).getTime() - sessionDate(b).getTime());

  const bestSoFar = new Map<string, number>();
  const progress = new Map<string, ExerciseProgress>();
  const prEvents: PrEvent[] = [];

  for (const session of sessions) {
    const date = sessionDate(session);
    const inRange = !start || date >= start;

    for (const we of session.workoutExercises) {
      // This session's best set for the exercise, by estimated 1RM.
      let top: { weightKg: number; reps: number; e1rm: number } | null = null;
      for (const set of we.sets) {
        if (set.isWarmup) continue;
        const weightKg = toNumber(set.weightKg);
        const reps = toNumber(set.reps);
        if (weightKg <= 0 || reps <= 0) continue;
        const e1rm = estimate1RM(weightKg, reps);
        if (!top || e1rm > top.e1rm) top = { weightKg, reps, e1rm };
      }
      if (!top) continue;

      const { id, name } = we.exercise;
      const previousBest = bestSoFar.get(id);

      // The first time an exercise is logged sets the baseline — it isn't a
      // record because there was nothing to beat.
      if (
        previousBest !== undefined &&
        top.e1rm > previousBest + PR_EPSILON_KG
      ) {
        if (inRange) {
          prEvents.push({
            date: date.toISOString(),
            exerciseId: id,
            exercise: name,
            weightKg: top.weightKg,
            reps: top.reps,
            estimated1RM: round1(top.e1rm),
            previousBest: round1(previousBest),
          });
        }
      }
      if (previousBest === undefined || top.e1rm > previousBest) {
        bestSoFar.set(id, top.e1rm);
      }

      if (inRange) {
        const entry = progress.get(id) ?? {
          exerciseId: id,
          exercise: name,
          sessions: [],
        };
        entry.sessions.push({
          date: date.toISOString(),
          estimated1RM: round1(top.e1rm),
          weightKg: top.weightKg,
          reps: top.reps,
        });
        progress.set(id, entry);
      }
    }
  }

  const exercises = Array.from(progress.values()).sort(
    (a, b) =>
      b.sessions.length - a.sessions.length ||
      a.exercise.localeCompare(b.exercise),
  );

  return NextResponse.json({
    totalPRs: prEvents.length,
    exercisesWithPRs: new Set(prEvents.map((e) => e.exerciseId)).size,
    recentPRs: prEvents.reverse().slice(0, RECENT_PR_LIMIT),
    exercises,
  } satisfies PrsPayload);
});
