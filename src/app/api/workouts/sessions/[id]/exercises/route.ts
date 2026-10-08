import { NextResponse } from "next/server";

import { db } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";
import { addExerciseSchema } from "@/lib/schemas";
import { withApi, NotFoundError } from "@/lib/api-helpers";
import { findUsableExercise } from "@/lib/exercise-ownership";

export const POST = withApi(async (request, { params }) => {
  const { id } = await params;
  const user = await getCurrentUser();
  const payload = await request.json();
  const parsed = addExerciseSchema.safeParse(payload);

  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.flatten().fieldErrors },
      { status: 400 },
    );
  }

  const session = await db.workoutSession.findFirst({
    where: { id, userId: user.id },
  });
  if (!session) {
    throw new NotFoundError("Session not found");
  }

  // Only the user's own exercises or the public library. Without this, any
  // exercise id — including another user's private one — could be added,
  // and the response would echo its details back.
  await findUsableExercise(user.id, parsed.data.exerciseId);

  // Server-assigned position (max + 1), never the client's: a client order
  // or a count-based guess collides with @@unique([sessionId, order]).
  const { _max } = await db.workoutExercise.aggregate({
    where: { sessionId: id },
    _max: { order: true },
  });

  const workoutExercise = await db.workoutExercise.create({
    data: {
      sessionId: id,
      exerciseId: parsed.data.exerciseId,
      order: (_max.order ?? 0) + 1,
      notes: parsed.data.notes ?? null,
    },
    include: {
      exercise: true,
      sets: true,
    },
  });

  return NextResponse.json(workoutExercise, { status: 201 });
});
