import { NextResponse } from "next/server";

import { db } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";
import { withApi } from "@/lib/api-helpers";

/**
 * GET /api/workouts/exercises/[id]/previous
 *
 * The work sets from the most recent COMPLETED session in which this
 * exercise had any — powers the "Last time: 60kg × 8 · 60kg × 8 · 62.5kg × 6"
 * line in the active workout panel. Ownership-scoped: only the current
 * user's completed sessions are considered, so a foreign exerciseId simply
 * yields an empty set (no data is exposed).
 *
 * A session where the exercise was added but skipped (no work sets) is passed
 * over; picking it would hide all earlier history until the exercise is
 * logged again.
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
      workoutExercises: {
        some: { exerciseId: id, sets: { some: { isWarmup: false } } },
      },
    },
    // startedAt, not completedAt: it is always set, while completedAt is null
    // on sessions an older PATCH bug cleared, and Postgres sorts those NULLs
    // first in a descending order. Only one workout can be live at a time, so
    // start order is finish order.
    orderBy: { startedAt: "desc" },
    select: {
      name: true,
      completedAt: true,
      workoutExercises: {
        where: { exerciseId: id },
        orderBy: { order: "asc" },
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

  // The exercise can appear more than once in a session (added again by
  // hand), so join every entry's sets, renumbered in workout order.
  const sets = session.workoutExercises
    .flatMap((entry) => entry.sets)
    .map((set, index) => ({ ...set, order: index + 1 }));

  return NextResponse.json({
    sets,
    sessionName: session.name,
    completedAt: session.completedAt,
  });
});
