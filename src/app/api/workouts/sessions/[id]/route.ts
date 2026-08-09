import { NextResponse } from "next/server";
import { z } from "zod";

import { db } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";

const updateSessionSchema = z.object({
  status: z.enum(["IN_PROGRESS", "PAUSED", "COMPLETED", "CANCELED"]).optional(),
  notes: z.string().trim().optional(),
  durationSeconds: z.number().int().nonnegative().optional(),
});

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;

  const session = await db.workoutSession.findUnique({
    where: { id },
    include: {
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
    return NextResponse.json({ error: "Session not found" }, { status: 404 });
  }

  return NextResponse.json(session);
}

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const { id } = await params;
    const payload = await request.json();
    const parsed = updateSessionSchema.safeParse(payload);

    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.flatten().fieldErrors },
        { status: 400 },
      );
    }

    const user = await getCurrentUser();
    const now = new Date();
    const nextStatus = parsed.data.status;

    const existingSession = await db.workoutSession.findUnique({
      where: { id },
    });

    if (!existingSession || existingSession.userId !== user.id) {
      return NextResponse.json({ error: "Session not found" }, { status: 404 });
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
  } catch (error) {
    console.error("Failed to update workout session", error);
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Unknown error" },
      { status: 500 },
    );
  }
}

export async function DELETE(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const { id } = await params;
    const user = await getCurrentUser();

    const existingSession = await db.workoutSession.findUnique({
      where: { id },
    });

    if (!existingSession || existingSession.userId !== user.id) {
      return NextResponse.json({ error: "Session not found" }, { status: 404 });
    }

    await db.workoutSession.delete({
      where: { id },
    });

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("Failed to delete workout session", error);
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Unknown error" },
      { status: 500 },
    );
  }
}
