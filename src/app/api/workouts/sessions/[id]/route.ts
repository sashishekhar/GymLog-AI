import { NextResponse } from "next/server";

import { db } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";
import { updateSessionSchema } from "@/lib/schemas";
import { withApi, NotFoundError } from "@/lib/api-helpers";
import type { Prisma } from "@/generated/prisma/client";

/** A workout left open overnight shouldn't record a 14-hour session. */
const MAX_RECORDED_DURATION_S = 6 * 3600;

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

  // Timestamps change only when the STATUS changes. The old code rewrote
  // pausedAt/completedAt on every PATCH, so saving notes on a finished
  // workout erased its completedAt (dropping it from history, streaks and
  // analytics) and finishing twice moved its date.
  const data: Prisma.WorkoutSessionUpdateInput = {
    notes: parsed.data.notes,
    durationSeconds: parsed.data.durationSeconds,
  };
  if (nextStatus && nextStatus !== existingSession.status) {
    data.status = nextStatus;
    data.pausedAt = nextStatus === "PAUSED" ? now : null;
    data.completedAt = nextStatus === "COMPLETED" ? now : null;
    if (
      nextStatus === "COMPLETED" &&
      parsed.data.durationSeconds === undefined
    ) {
      // The client never sends a duration, so record wall-clock time from
      // start (pauses aren't tracked separately), capped.
      data.durationSeconds = Math.min(
        MAX_RECORDED_DURATION_S,
        Math.max(
          0,
          Math.round(
            (now.getTime() - existingSession.startedAt.getTime()) / 1000,
          ),
        ),
      );
    }
  }

  const session = await db.workoutSession.update({
    where: { id },
    data,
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
