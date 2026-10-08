import { NextResponse } from "next/server";

import { db } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";
import { templateSchema } from "@/lib/schemas";
import { assertExercisesUsable } from "@/lib/exercise-ownership";
import { withApi, NotFoundError } from "@/lib/api-helpers";

export const GET = withApi(async (_request, { params }) => {
  const { id } = await params;
  const user = await getCurrentUser();

  const template = await db.workoutTemplate.findFirst({
    where: { id, userId: user.id },
    include: {
      templateExercises: {
        include: { exercise: true },
        orderBy: { order: "asc" },
      },
    },
  });

  if (!template) {
    throw new NotFoundError("Template not found");
  }

  return NextResponse.json(template);
});

export const PUT = withApi(async (request, { params }) => {
  const { id } = await params;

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

  // Ownership-scoped: a user may only edit their own template.
  const existing = await db.workoutTemplate.findFirst({
    where: { id, userId: user.id },
    select: { id: true },
  });

  if (!existing) {
    throw new NotFoundError("Template not found");
  }

  // Re-validate the FULL incoming list, not just new ids: the replace below
  // deletes every current templateExercise, so a foreign private exerciseId
  // must be rejected here or DELETE+recreate would silently allow what POST
  // forbids.
  await assertExercisesUsable(
    user.id,
    parsed.data.exercises.map((e) => e.exerciseId),
  );

  // Transactional replace: delete all current rows, then create the new set
  // inside the SAME transaction so @@unique([templateId, order]) can never
  // collide mid-flight. Orders are renumbered strictly by array position
  // (never the client's `order`) to keep the sequence deterministic. A
  // session or routine-day linked to this template is unaffected — their
  // templateId columns are onDelete SetNull.
  const template = await db.$transaction(async (tx) => {
    await tx.templateExercise.deleteMany({ where: { templateId: id } });

    if (parsed.data.exercises.length > 0) {
      await tx.templateExercise.createMany({
        data: parsed.data.exercises.map((exercise, index) => ({
          templateId: id,
          exerciseId: exercise.exerciseId,
          order: index + 1,
          targetSets: exercise.targetSets ?? 3,
          targetRepsMin: exercise.targetRepsMin ?? null,
          targetRepsMax: exercise.targetRepsMax ?? null,
          targetRpe: exercise.targetRpe ?? null,
          targetPercent1RM: exercise.targetPercent1RM ?? null,
          notes: exercise.notes ?? null,
        })),
      });
    }

    return tx.workoutTemplate.update({
      where: { id },
      data: {
        name: parsed.data.name,
        description: parsed.data.description ?? null,
      },
      include: {
        templateExercises: {
          include: { exercise: true },
          orderBy: { order: "asc" },
        },
      },
    });
  });

  return NextResponse.json(template);
});

export const DELETE = withApi(async (_request, { params }) => {
  const { id } = await params;
  const user = await getCurrentUser();

  const template = await db.workoutTemplate.findFirst({
    where: { id, userId: user.id },
  });

  if (!template) {
    throw new NotFoundError("Template not found");
  }

  await db.workoutTemplate.delete({ where: { id } });

  return NextResponse.json({ success: true });
});
