import { NextResponse } from "next/server";
import { z } from "zod";

import { db } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";

const templateSchema = z.object({
  name: z.string().trim().min(1, "Template name is required"),
  description: z.string().trim().optional(),
  exercises: z
    .array(
      z.object({
        exerciseId: z.string().trim().min(1),
        order: z.number().int().positive().optional(),
        targetSets: z.number().int().positive().optional(),
        targetRepsMin: z.number().int().positive().optional(),
        targetRepsMax: z.number().int().positive().optional(),
        notes: z.string().trim().optional(),
      }),
    )
    .default([]),
});

export async function GET() {
  const user = await getCurrentUser();

  const templates = await db.workoutTemplate.findMany({
    where: { userId: user.id },
    orderBy: { createdAt: "desc" },
    include: {
      templateExercises: {
        include: { exercise: true },
        orderBy: { order: "asc" },
      },
    },
  });

  return NextResponse.json(templates);
}

export async function POST(request: Request) {
  const payload = await request.json();
  const parsed = templateSchema.safeParse(payload);

  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.flatten().fieldErrors },
      { status: 400 },
    );
  }

  const user = await getCurrentUser();

  const template = await db.workoutTemplate.create({
    data: {
      userId: user.id,
      name: parsed.data.name,
      description: parsed.data.description ?? null,
      templateExercises: {
        create: parsed.data.exercises.map((exercise, index) => ({
          exerciseId: exercise.exerciseId,
          order: exercise.order ?? index + 1,
          targetSets: exercise.targetSets ?? 3,
          targetRepsMin: exercise.targetRepsMin ?? null,
          targetRepsMax: exercise.targetRepsMax ?? null,
          notes: exercise.notes ?? null,
        })),
      },
    },
    include: {
      templateExercises: {
        include: { exercise: true },
        orderBy: { order: "asc" },
      },
    },
  });

  return NextResponse.json(template, { status: 201 });
}
