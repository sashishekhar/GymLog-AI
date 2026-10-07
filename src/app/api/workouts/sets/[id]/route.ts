import { NextResponse } from "next/server";

import { db } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";
import { updateSetSchema } from "@/lib/schemas";
import { withApi, NotFoundError } from "@/lib/api-helpers";

async function verifySetOwnership(setId: string, userId: string) {
  const set = await db.workoutSet.findUnique({
    where: { id: setId },
    include: {
      workoutExercise: {
        include: { workoutSession: { select: { userId: true } } },
      },
    },
  });

  if (!set || set.workoutExercise.workoutSession.userId !== userId) {
    return null;
  }

  return set;
}

export const PATCH = withApi(async (request, { params }) => {
  const { id } = await params;
  const user = await getCurrentUser();
  const payload = await request.json();
  const parsed = updateSetSchema.safeParse(payload);

  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.flatten().fieldErrors },
      { status: 400 },
    );
  }

  const set = await verifySetOwnership(id, user.id);
  if (!set) {
    throw new NotFoundError("Set not found");
  }

  // Pass the validated values straight through: Prisma treats `undefined` as
  // "leave unchanged", `null` as "clear the column", and a number as "set it".
  // The old `?? undefined` made it impossible for a client to clear a field.
  const updated = await db.workoutSet.update({
    where: { id },
    data: {
      weightKg: parsed.data.weightKg,
      reps: parsed.data.reps,
      notes: parsed.data.notes,
      rpe: parsed.data.rpe,
    },
  });

  return NextResponse.json(updated);
});

export const DELETE = withApi(async (_request, { params }) => {
  const { id } = await params;
  const user = await getCurrentUser();

  const set = await verifySetOwnership(id, user.id);
  if (!set) {
    throw new NotFoundError("Set not found");
  }

  await db.$transaction(async (tx) => {
    await tx.workoutSet.delete({ where: { id } });

    // Renumber the surviving sets so `order` stays contiguous (1..N). This is
    // what makes server-side `_max + 1` assignment on the POST route always
    // mint a fresh slot; without it a delete leaves gaps (1,3) and the active
    // session would show non-sequential "Set" labels. Contiguity also means a
    // future cascade renumber is already correct.
    const siblings = await tx.workoutSet.findMany({
      where: { workoutExerciseId: set.workoutExerciseId },
      orderBy: { order: "asc" },
      select: { id: true },
    });
    for (let index = 0; index < siblings.length; index++) {
      await tx.workoutSet.update({
        where: { id: siblings[index].id },
        data: { order: index + 1 },
      });
    }
  });

  return NextResponse.json({ success: true });
});
