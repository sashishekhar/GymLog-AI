import { NextResponse } from "next/server";

import { db } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";
import { withApi } from "@/lib/api-helpers";

/**
 * GET /api/workouts/exercises/[id]/previous
 *
 * The most recent COMPLETED session's sets for this exercise — powers the
 * "Last session: 60kg × 8 · 60kg × 8 · 62.5kg × 6" line in the active
 * workout panel. Ownership-scoped: only the current user's completed
 * sessions are considered, so a foreign exerciseId simply yields an empty
 * set (no data is exposed).
 *
 * Response:
 *   { sets: Array<{ weightKg, reps, order }>, sessionName, completedAt }
 * where `sets` is `[]` when the exercise has never been logged in a
 * completed session (the UI shows nothing rather than an error).
 */
export const GET = withApi(async (_request, { params }) => {
  const { id } = await params;
  const user = await getCurrentUser();

  const session = await db.workoutSession.findFirst({
    where: {
      userId: user.id,
      status: "COMPLETED",
      workoutExercises: { some: { exerciseId: id } },
    },
    orderBy: { completedAt: "desc" },
    select: {
      name: true,
      completedAt: true,
      workoutExercises: {
        where: { exerciseId: id },
        select: {
          sets: {
            // Work sets only — warmup sets are noise when the user is picking
            // their working weight off the previous session.
            where: { isWarmup: false },
            orderBy: { order: "asc" },
            select: { weightKg: true, reps: true, order: true },
          },
        },
      },
    },
  });

  if (!session) {
    return NextResponse.json({
      sets: [],
      sessionName: null,
      completedAt: null,
    });
  }

  // `some` guarantees ≥1 matching workoutExercise, so the first is the one.
  const exerciseEntry = session.workoutExercises[0];

  return NextResponse.json({
    sets: exerciseEntry?.sets ?? [],
    sessionName: session.name,
    completedAt: session.completedAt,
  });
});
