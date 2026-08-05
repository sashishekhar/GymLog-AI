import { NextResponse } from "next/server";
import { z } from "zod";

import { db } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";

const addExerciseSchema = z.object({
  exerciseId: z.string().trim().min(1),
  order: z.number().int().positive().optional(),
  notes: z.string().trim().optional(),
});

export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const { id } = await params;
    const user = await getCurrentUser();
    const payload = await request.json();
    const parsed = addExerciseSchema.safeParse(payload);

    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.flatten().fieldErrors },
        { status: 400 },
      );
    }

    const session = await db.workoutSession.findFirst({
      where: { id, userId: user.id },
    });
    if (!session) {
      return NextResponse.json({ error: "Session not found" }, { status: 404 });
    }

    const existingExerciseCount = await db.workoutExercise.count({
      where: { sessionId: id },
    });

    const workoutExercise = await db.workoutExercise.create({
      data: {
        sessionId: id,
        exerciseId: parsed.data.exerciseId,
        order: parsed.data.order ?? existingExerciseCount + 1,
        notes: parsed.data.notes ?? null,
      },
      include: {
        exercise: true,
        sets: true,
      },
    });

    return NextResponse.json(workoutExercise, { status: 201 });
  } catch (error) {
    console.error("Failed to add exercise to session", error);
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Unknown error" },
      { status: 500 },
    );
  }
}
