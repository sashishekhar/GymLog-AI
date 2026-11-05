import { NextResponse } from "next/server";

import { db } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";
import { withApi, ConflictError, NotFoundError } from "@/lib/api-helpers";

/**
 * DELETE /api/workouts/exercises/[id]
 *
 * Removes an exercise (a WorkoutExercise row) from a live workout, with its
 * sets (cascade). Ownership-scoped: another user's entry is a 404. Finished
 * workouts are history and can't be edited this way (409).
 */
export const DELETE = withApi(async (_request, { params }) => {
  const { id } = await params;
  const user = await getCurrentUser();

  const entry = await db.workoutExercise.findFirst({
    where: { id, workoutSession: { userId: user.id } },
    select: { workoutSession: { select: { status: true } } },
  });
  if (!entry) {
    throw new NotFoundError("Exercise not found in this workout");
  }

  const { status } = entry.workoutSession;
  if (status !== "IN_PROGRESS" && status !== "PAUSED") {
    throw new ConflictError(
      "Exercises can only be removed from a workout in progress.",
    );
  }

  await db.workoutExercise.delete({ where: { id } });

  return NextResponse.json({ success: true });
});
