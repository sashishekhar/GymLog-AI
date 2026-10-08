import { NextResponse } from "next/server";

import { db } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";
import { templateSchema } from "@/lib/schemas";
import { assertExercisesUsable } from "@/lib/exercise-ownership";
import { withApi } from "@/lib/api-helpers";

export const GET = withApi(async () => {
  const user = await getCurrentUser();

  const templates = await db.workoutTemplate.findMany({
    where: { userId: user.id },
    orderBy: { createdAt: "desc" },
    include: {
      templateExercises: {
        include: { exercise: true },
        orderBy: { order: "asc" },
      },
    },
  });

  return NextResponse.json(templates);
});

export const POST = withApi(async (request) => {
  let payload: unknown;
  try {
    payload = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const parsed = templateSchema.safeParse(payload);

  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.flatten().fieldErrors },
      { status: 400 },
    );
  }

  const user = await getCurrentUser();

  // Only allow linking exercises the user owns or that are part of the
  // public library — never another user's private exercise.
  await assertExercisesUsable(
    user.id,
    parsed.data.exercises.map((e) => e.exerciseId),
  );

  const template = await db.workoutTemplate.create({
    data: {
      userId: user.id,
      name: parsed.data.name,
      description: parsed.data.description ?? null,
      templateExercises: {
        // Order is SERVER-RENUMBERED by array position (index + 1), exactly
        // like the PUT replace. Trusting a client-supplied order would let a
        // payload with two identical orders collide on
        // @@unique([templateId, order]) and surface as an unmapped P2002.
        create: parsed.data.exercises.map((exercise, index) => ({
          exerciseId: exercise.exerciseId,
          order: index + 1,
          targetSets: exercise.targetSets ?? 3,
          targetRepsMin: exercise.targetRepsMin ?? null,
          targetRepsMax: exercise.targetRepsMax ?? null,
          targetRpe: exercise.targetRpe ?? null,
          targetPercent1RM: exercise.targetPercent1RM ?? null,
          notes: exercise.notes ?? null,
        })),
      },
    },
    include: {
      templateExercises: {
        include: { exercise: true },
        orderBy: { order: "asc" },
      },
    },
  });

  return NextResponse.json(template, { status: 201 });
});
