import { NextResponse } from "next/server";

import { db } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";
import { addExerciseSchema } from "@/lib/schemas";
import { withApi, NotFoundError } from "@/lib/api-helpers";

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

  const existingExerciseCount = await db.workoutExercise.count({
    where: { sessionId: id },
  });

  const workoutExercise = await db.workoutExercise.create({
    data: {
      sessionId: id,
      exerciseId: parsed.data.exerciseId,
      order: parsed.data.order ?? existingExerciseCount + 1,
      notes: parsed.data.notes ?? null,
    },
    include: {
      exercise: true,
      sets: true,
    },
  });

  return NextResponse.json(workoutExercise, { status: 201 });
});
