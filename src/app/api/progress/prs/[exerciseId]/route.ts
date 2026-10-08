import { NextResponse } from "next/server";

import { db } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";
import { withApi, ValidationError } from "@/lib/api-helpers";

export const GET = withApi(async (_request, { params }) => {
  const { exerciseId } = await params;
  const user = await getCurrentUser();

  if (!exerciseId) {
    throw new ValidationError("Missing exerciseId");
  }

  const prs = await db.workoutSet.groupBy({
    by: ["reps"],
    where: {
      // Real working sets only: warm-ups and abandoned (canceled) workouts
      // used to count as records.
      isWarmup: false,
      workoutExercise: {
        exerciseId: exerciseId,
        workoutSession: {
          userId: user.id,
          status: { not: "CANCELED" },
        },
      },
      reps: {
        not: null,
      },
      weightKg: {
        not: null,
      },
    },
    _max: {
      weightKg: true,
    },
    orderBy: {
      reps: "asc",
    },
  });

  return NextResponse.json(prs);
});
