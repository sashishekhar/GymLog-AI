import { NextResponse } from "next/server";
import { z } from "zod";

import { db } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";

const setSchema = z.object({
  order: z.number().int().positive(),
  weightKg: z.number().optional(),
  reps: z.number().int().positive().optional(),
  durationSeconds: z.number().int().positive().optional(),
  distanceMeters: z.number().optional(),
  rpe: z.number().optional(),
  isWarmup: z.boolean().optional(),
  isFailure: z.boolean().optional(),
  notes: z.string().trim().optional(),
});

export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  const user = await getCurrentUser();
  const payload = await request.json();
  const parsed = setSchema.safeParse(payload);

  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.flatten().fieldErrors },
      { status: 400 },
    );
  }

  const workoutExercise = await db.workoutExercise.findFirst({
    where: { id, workoutSession: { userId: user.id } },
  });

  if (!workoutExercise) {
    return NextResponse.json({ error: "Exercise not found" }, { status: 404 });
  }

  const set = await db.workoutSet.create({
    data: {
      workoutExerciseId: id,
      order: parsed.data.order,
      weightKg: parsed.data.weightKg ? parsed.data.weightKg : null,
      reps: parsed.data.reps ?? null,
      durationSeconds: parsed.data.durationSeconds ?? null,
      distanceMeters: parsed.data.distanceMeters ? parsed.data.distanceMeters : null,
      rpe: parsed.data.rpe ? parsed.data.rpe : null,
      isWarmup: parsed.data.isWarmup ?? false,
      isFailure: parsed.data.isFailure ?? false,
      notes: parsed.data.notes ?? null,
      completedAt: new Date(),
    },
  });

  return NextResponse.json(set, { status: 201 });
}
