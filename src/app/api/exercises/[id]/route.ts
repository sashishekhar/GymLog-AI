import { NextResponse } from "next/server";

import { db } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";
import { updateExerciseSchema } from "@/lib/schemas";
import { withApi, ValidationError } from "@/lib/api-helpers";
import {
  assertExerciseNameFree,
  findUsableExercise,
} from "@/lib/exercise-ownership";

/**
 * Edit (e.g. rename) one of the user's own exercises. Public library
 * exercises are shared by every account, so they are read-only — the error
 * points the user at Clone instead.
 */
export const PATCH = withApi(async (request, { params }) => {
  const { id } = await params;
  const user = await getCurrentUser();
  const parsed = updateExerciseSchema.safeParse(await request.json());

  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.flatten().fieldErrors },
      { status: 400 },
    );
  }

  const exercise = await findUsableExercise(user.id, id);
  if (exercise.userId !== user.id) {
    throw new ValidationError(
      "Library exercises can't be edited. Clone it to make your own version.",
      "READ_ONLY",
    );
  }

  if (parsed.data.name) {
    await assertExerciseNameFree(user.id, parsed.data.name, id);
  }

  const updated = await db.exercise.update({
    where: { id },
    data: parsed.data,
  });

  return NextResponse.json(updated);
});
