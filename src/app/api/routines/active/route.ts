import { NextResponse } from "next/server";

import { db } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";
import { activateRoutineSchema } from "@/lib/schemas";
import { withApi, NotFoundError } from "@/lib/api-helpers";

export const GET = withApi(async () => {
  const user = await getCurrentUser();

  const active = await db.weeklyRoutine.findFirst({
    where: { userId: user.id, isActive: true },
    include: {
      days: {
        select: { dayOfWeek: true, isRestDay: true },
        orderBy: { order: "asc" },
      },
    },
  });

  return NextResponse.json({ activeRoutine: active ?? null });
});

export const POST = withApi(async (request) => {
  const user = await getCurrentUser();
  const payload = await request.json();
  const parsed = activateRoutineSchema.safeParse(payload);

  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.flatten().fieldErrors },
      { status: 400 },
    );
  }

  const routine = await db.weeklyRoutine.findFirst({
    where: { id: parsed.data.routineId, userId: user.id },
  });

  if (!routine) {
    throw new NotFoundError("Routine not found");
  }

  await db.$transaction(async (tx) => {
    await tx.weeklyRoutine.updateMany({
      where: { userId: user.id, isActive: true },
      data: { isActive: false },
    });
    await tx.weeklyRoutine.update({
      where: { id: routine.id },
      data: { isActive: true },
    });
  });

  return NextResponse.json({ success: true, routineId: routine.id });
});
