import { NextResponse } from "next/server";

import { db } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";
import { updateSessionSchema } from "@/lib/schemas";
import { withApi, NotFoundError } from "@/lib/api-helpers";

export const GET = withApi(async (_request, { params }) => {
  const { id } = await params;
  const user = await getCurrentUser();

  // Ownership-scoped: a user may only ever read their own session.
  const session = await db.workoutSession.findFirst({
    where: { id, userId: user.id },
    include: {
      deload: true,
      workoutExercises: {
        include: {
          exercise: true,
          sets: {
            orderBy: { order: "asc" },
          },
        },
        orderBy: { order: "asc" },
      },
    },
  });

  if (!session) {
    throw new NotFoundError("Session not found");
  }

  return NextResponse.json(session);
});

export const PATCH = withApi(async (request, { params }) => {
  const { id } = await params;
  const user = await getCurrentUser();
  const payload = await request.json();
  const parsed = updateSessionSchema.safeParse(payload);

  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.flatten().fieldErrors },
      { status: 400 },
    );
  }

  const now = new Date();
  const nextStatus = parsed.data.status;

  const existingSession = await db.workoutSession.findFirst({
    where: { id, userId: user.id },
  });

  if (!existingSession) {
    throw new NotFoundError("Session not found");
  }

  const session = await db.workoutSession.update({
    where: { id },
    data: {
      status: nextStatus,
      notes: parsed.data.notes,
      durationSeconds: parsed.data.durationSeconds,
      pausedAt: nextStatus === "PAUSED" ? now : null,
      completedAt: nextStatus === "COMPLETED" ? now : null,
    },
    include: {
      deload: true,
      workoutExercises: {
        include: {
          exercise: true,
          sets: {
            orderBy: { order: "asc" },
          },
        },
      },
    },
  });

  return NextResponse.json(session);
});

export const DELETE = withApi(async (_request, { params }) => {
  const { id } = await params;
  const user = await getCurrentUser();

  const existingSession = await db.workoutSession.findFirst({
    where: { id, userId: user.id },
  });

  if (!existingSession) {
    throw new NotFoundError("Session not found");
  }

  await db.workoutSession.delete({ where: { id } });

  return NextResponse.json({ success: true });
});
