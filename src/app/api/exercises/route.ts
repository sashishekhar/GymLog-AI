import { NextResponse } from "next/server";
import { z } from "zod";

import { db } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";

const exerciseSchema = z.object({
  name: z.string().trim().min(1, "Exercise name is required"),
  primaryMuscleGroup: z.string().trim().min(1, "Primary muscle group is required"),
  category: z
    .enum(["STRENGTH", "CARDIO", "MOBILITY", "BODYWEIGHT", "OTHER"])
    .optional(),
  equipment: z.string().trim().optional(),
  instructions: z.string().trim().optional(),
});

export async function GET(request: Request) {
  const user = await getCurrentUser();
  const url = new URL(request.url);
  const scope = url.searchParams.get("scope") ?? "all";

  const where =
    scope === "all"
      ? { OR: [{ userId: user.id }, { isPublic: true }] }
      : scope === "public"
        ? { isPublic: true }
        : { userId: user.id };

  const exercises = await db.exercise.findMany({
    where,
    orderBy: [{ category: "asc" }, { name: "asc" }],
  });

  return NextResponse.json(exercises);
}

export async function POST(request: Request) {
  try {
    const payload = await request.json();
    const parsed = exerciseSchema.safeParse(payload);

    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.flatten().fieldErrors },
        { status: 400 },
      );
    }

    const user = await getCurrentUser();

    const exercise = await db.exercise.create({
      data: {
        userId: user.id,
        name: parsed.data.name,
        primaryMuscleGroup: parsed.data.primaryMuscleGroup,
        category: parsed.data.category ?? "STRENGTH",
        equipment: parsed.data.equipment ?? null,
        instructions: parsed.data.instructions ?? null,
      },
    });

    return NextResponse.json(exercise, { status: 201 });
  } catch (error) {
    console.error("Failed to create exercise", error);
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Unknown error" },
      { status: 500 },
    );
  }
}
