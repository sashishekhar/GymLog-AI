import { NextResponse } from "next/server";

import { db } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";
import { exerciseSchema } from "@/lib/schemas";
import { withApi } from "@/lib/api-helpers";
import { assertExerciseNameFree } from "@/lib/exercise-ownership";

export const GET = withApi(async (request) => {
  const user = await getCurrentUser();
  const url = new URL(request.url);
  const scope = url.searchParams.get("scope") ?? "all";

  // Library is PUBLIC by default: every user sees the shared library PLUS the
  // custom exercises they created. Only the signed-in owner ever sees their
  // own custom exercises; the public library is shared by everyone.
  const where =
    scope === "public"
      ? { isPublic: true }
      : scope === "custom"
        ? { userId: user.id }
        : { OR: [{ userId: user.id }, { isPublic: true }] };

  const exercises = await db.exercise.findMany({
    where,
    orderBy: [{ category: "asc" }, { name: "asc" }],
  });

  return NextResponse.json(exercises);
});

export const POST = withApi(async (request) => {
  const payload = await request.json();
  const parsed = exerciseSchema.safeParse(payload);

  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.flatten().fieldErrors },
      { status: 400 },
    );
  }

  const user = await getCurrentUser();

  // Same rule as clone/rename: no two exercises with one name in a library
  // (they'd be indistinguishable in pickers and split their progress).
  await assertExerciseNameFree(user.id, parsed.data.name);

  // Custom exercises are owned by the creator and stay private to them.
  // `isPublic` defaults to false in the schema, so a user's creation is
  // never exposed in another account's library.
  const exercise = await db.exercise.create({
    data: {
      userId: user.id,
      name: parsed.data.name,
      primaryMuscleGroup: parsed.data.primaryMuscleGroup,
      category: parsed.data.category ?? "STRENGTH",
      equipment: parsed.data.equipment ?? null,
      instructions: parsed.data.instructions ?? null,
    },
  });

  return NextResponse.json(exercise, { status: 201 });
});
