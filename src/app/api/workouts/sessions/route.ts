import { NextResponse } from "next/server";

import { db } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";
import { createSessionSchema } from "@/lib/schemas";
import { withApi, ValidationError } from "@/lib/api-helpers";

const SESSION_INCLUDE = {
  workoutExercises: {
    include: {
      exercise: true,
      sets: {
        orderBy: { order: "asc" },
      },
    },
    orderBy: { order: "asc" },
  },
} as const;

export const GET = withApi(async () => {
  const user = await getCurrentUser();

  const sessions = await db.workoutSession.findMany({
    where: { userId: user.id },
    orderBy: { startedAt: "desc" },
    take: 100,
    include: SESSION_INCLUDE,
  });

  return NextResponse.json(sessions);
});

export const POST = withApi(async (request) => {
  const payload = await request.json();
  const parsed = createSessionSchema.safeParse(payload);

  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.flatten().fieldErrors },
      { status: 400 },
    );
  }

  const user = await getCurrentUser();

  // Ownership-scoped: only the user's own template may instantiate a session.
  // Resolved BEFORE creating the session so a foreign template ID returns a
  // 400 without persisting a garbage empty session row.
  const template = parsed.data.templateId
    ? await db.workoutTemplate.findFirst({
        where: { id: parsed.data.templateId, userId: user.id },
        include: {
          templateExercises: {
            include: { exercise: true },
            orderBy: { order: "asc" },
          },
        },
      })
    : null;

  if (parsed.data.templateId && !template) {
    throw new ValidationError("Template not found");
  }

  const sessionName = template?.name ?? parsed.data.name ?? "Workout";

  const session = await db.workoutSession.create({
    data: {
      userId: user.id,
      name: sessionName,
      templateId: template?.id ?? null,
      status: "IN_PROGRESS",
    },
  });

  if (template) {
    await Promise.all(
      template.templateExercises.map((templateExercise, index) =>
        db.workoutExercise.create({
          data: {
            sessionId: session.id,
            exerciseId: templateExercise.exerciseId,
            order: templateExercise.order ?? index + 1,
            notes: templateExercise.notes ?? null,
            targetSets: templateExercise.targetSets ?? null,
          },
        }),
      ),
    );
  }

  const populatedSession = await db.workoutSession.findUniqueOrThrow({
    where: { id: session.id },
    include: SESSION_INCLUDE,
  });

  return NextResponse.json(populatedSession, { status: 201 });
});
