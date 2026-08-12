import { NextResponse } from "next/server";

import { db } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";
import { exerciseSchema } from "@/lib/schemas";
import { withApi } from "@/lib/api-helpers";

export const GET = withApi(async (request) => {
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
});

export const POST = withApi(async (request) => {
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
});
