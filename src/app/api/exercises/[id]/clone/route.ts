import { NextResponse } from "next/server";

import { db } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";
import { cloneExerciseSchema } from "@/lib/schemas";
import { withApi } from "@/lib/api-helpers";
import {
  assertExerciseNameFree,
  findUsableExercise,
} from "@/lib/exercise-ownership";

/**
 * Copies an exercise (public or the user's own) into a new user-owned one,
 * e.g. "Bench Press" → "Tempo Bench Press". The copy keeps the muscles,
 * equipment, demo, video and form cue but none of the history: it is a separate
 * exerciseId, so its progress is tracked on its own.
 */
export const POST = withApi(async (request, { params }) => {
  const { id } = await params;
  const user = await getCurrentUser();
  const parsed = cloneExerciseSchema.safeParse(await request.json());

  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.flatten().fieldErrors },
      { status: 400 },
    );
  }

  const source = await findUsableExercise(user.id, id);
  await assertExerciseNameFree(user.id, parsed.data.name);

  const clone = await db.$transaction(async (tx) => {
    const created = await tx.exercise.create({
      data: {
        userId: user.id,
        isPublic: false,
        name: parsed.data.name,
        category: source.category,
        primaryMuscleGroup: source.primaryMuscleGroup,
        secondaryMuscles: source.secondaryMuscles,
        equipment: source.equipment,
        force: source.force,
        mechanic: source.mechanic,
        instructions: source.instructions,
        // A variation shows the original's photos, steps and video.
        demoKey: source.demoKey,
        videoUrl: source.videoUrl,
      },
    });

    // Carry the user's pinned cue and video over — a variation usually
    // shares them.
    const note = await tx.exerciseNote.findUnique({
      where: { userId_exerciseId: { userId: user.id, exerciseId: id } },
      select: { cue: true, videoUrl: true },
    });
    if (note) {
      await tx.exerciseNote.create({
        data: {
          userId: user.id,
          exerciseId: created.id,
          cue: note.cue,
          videoUrl: note.videoUrl,
        },
      });
    }
    return created;
  });

  return NextResponse.json(clone, { status: 201 });
});
