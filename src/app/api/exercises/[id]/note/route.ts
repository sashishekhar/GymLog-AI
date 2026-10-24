import { NextResponse } from "next/server";

import { db } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";
import { exerciseNoteSchema } from "@/lib/schemas";
import { withApi } from "@/lib/api-helpers";
import { findUsableExercise } from "@/lib/exercise-ownership";

/**
 * The user's own notes on an exercise: a pinned form cue and their pick of
 * video (it beats the curated one). Personal: never shared or copied to
 * anyone else.
 */

const EMPTY = { cue: null, videoUrl: null, updatedAt: null };
const SELECT = { cue: true, videoUrl: true, updatedAt: true } as const;

/** GET → { cue, videoUrl, updatedAt }, all null when there is no note. */
export const GET = withApi(async (_request, { params }) => {
  const { id } = await params;
  const user = await getCurrentUser();
  await findUsableExercise(user.id, id);

  const note = await db.exerciseNote.findUnique({
    where: { userId_exerciseId: { userId: user.id, exerciseId: id } },
    select: SELECT,
  });

  return NextResponse.json(note ?? EMPTY);
});

/**
 * PUT { cue?, videoUrl? } — updates whichever is sent and keeps the other.
 * When both end up empty the note is deleted.
 */
export const PUT = withApi(async (request, { params }) => {
  const { id } = await params;
  const user = await getCurrentUser();
  const parsed = exerciseNoteSchema.safeParse(
    await request.json().catch(() => null),
  );

  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.flatten().fieldErrors },
      { status: 400 },
    );
  }

  await findUsableExercise(user.id, id);
  const key = { userId_exerciseId: { userId: user.id, exerciseId: id } };
  const existing = await db.exerciseNote.findUnique({
    where: key,
    select: SELECT,
  });

  const cue =
    parsed.data.cue !== undefined
      ? parsed.data.cue || null
      : (existing?.cue ?? null);
  const videoUrl =
    parsed.data.videoUrl !== undefined
      ? parsed.data.videoUrl
      : (existing?.videoUrl ?? null);

  if (!cue && !videoUrl) {
    await db.exerciseNote.deleteMany({
      where: { userId: user.id, exerciseId: id },
    });
    return NextResponse.json(EMPTY);
  }

  const note = await db.exerciseNote.upsert({
    where: key,
    create: { userId: user.id, exerciseId: id, cue, videoUrl },
    update: { cue, videoUrl },
    select: SELECT,
  });

  return NextResponse.json(note);
});
