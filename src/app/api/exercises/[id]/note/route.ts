import { NextResponse } from "next/server";

import { db } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";
import { exerciseNoteSchema } from "@/lib/schemas";
import { withApi } from "@/lib/api-helpers";
import { findUsableExercise } from "@/lib/exercise-ownership";

/** The user's pinned form cue for an exercise, or `{ cue: null }`. */
export const GET = withApi(async (_request, { params }) => {
  const { id } = await params;
  const user = await getCurrentUser();
  await findUsableExercise(user.id, id);

  const note = await db.exerciseNote.findUnique({
    where: { userId_exerciseId: { userId: user.id, exerciseId: id } },
    select: { cue: true, updatedAt: true },
  });

  return NextResponse.json({
    cue: note?.cue ?? null,
    updatedAt: note?.updatedAt ?? null,
  });
});

/** Sets the cue. An empty cue deletes it. */
export const PUT = withApi(async (request, { params }) => {
  const { id } = await params;
  const user = await getCurrentUser();
  const parsed = exerciseNoteSchema.safeParse(await request.json());

  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.flatten().fieldErrors },
      { status: 400 },
    );
  }

  await findUsableExercise(user.id, id);
  const key = { userId_exerciseId: { userId: user.id, exerciseId: id } };

  if (parsed.data.cue === "") {
    await db.exerciseNote.deleteMany({
      where: { userId: user.id, exerciseId: id },
    });
    return NextResponse.json({ cue: null, updatedAt: null });
  }

  const note = await db.exerciseNote.upsert({
    where: key,
    create: { userId: user.id, exerciseId: id, cue: parsed.data.cue },
    update: { cue: parsed.data.cue },
    select: { cue: true, updatedAt: true },
  });

  return NextResponse.json(note);
});
