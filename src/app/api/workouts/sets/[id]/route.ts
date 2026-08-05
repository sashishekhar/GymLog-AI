import { NextResponse } from "next/server";
import { z } from "zod";

import { db } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";

const updateSetSchema = z.object({
  weightKg: z.number().optional(),
  reps: z.number().int().positive().optional(),
  notes: z.string().trim().optional(),
});

async function verifySetOwnership(setId: string, userId: string) {
  const set = await db.workoutSet.findUnique({
    where: { id: setId },
    include: {
      workoutExercise: {
        include: { workoutSession: { select: { userId: true } } },
      },
    },
  });

  if (!set || set.workoutExercise.workoutSession.userId !== userId) {
    return null;
  }

  return set;
}

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  const user = await getCurrentUser();
  const payload = await request.json();
  const parsed = updateSetSchema.safeParse(payload);

  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.flatten().fieldErrors },
      { status: 400 },
    );
  }

  const set = await verifySetOwnership(id, user.id);
  if (!set) {
    return NextResponse.json({ error: "Set not found" }, { status: 404 });
  }

  const updated = await db.workoutSet.update({
    where: { id },
    data: {
      weightKg: parsed.data.weightKg ?? undefined,
      reps: parsed.data.reps ?? undefined,
      notes: parsed.data.notes ?? undefined,
    },
  });

  return NextResponse.json(updated);
}

export async function DELETE(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  const user = await getCurrentUser();

  const set = await verifySetOwnership(id, user.id);
  if (!set) {
    return NextResponse.json({ error: "Set not found" }, { status: 404 });
  }

  await db.workoutSet.delete({ where: { id } });

  return NextResponse.json({ success: true });
}
