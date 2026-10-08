import { NextResponse } from "next/server";

import { db } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";
import { updateRoutineSchema } from "@/lib/schemas";
import { withApi, NotFoundError } from "@/lib/api-helpers";
import { assertTemplatesOwned } from "@/lib/exercise-ownership";

export const GET = withApi(async (_request, { params }) => {
  const { id } = await params;
  const user = await getCurrentUser();

  const routine = await db.weeklyRoutine.findFirst({
    where: { id, userId: user.id },
    include: {
      days: {
        include: {
          workoutTemplate: {
            select: { id: true, name: true },
          },
        },
        orderBy: { order: "asc" },
      },
    },
  });

  if (!routine) {
    throw new NotFoundError("Routine not found");
  }

  return NextResponse.json(routine);
});

export const PUT = withApi(async (request, { params }) => {
  const { id } = await params;
  const user = await getCurrentUser();
  const payload = await request.json();
  const parsed = updateRoutineSchema.safeParse(payload);

  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.flatten().fieldErrors },
      { status: 400 },
    );
  }

  const existing = await db.weeklyRoutine.findFirst({
    where: { id, userId: user.id },
  });
  if (!existing) {
    throw new NotFoundError("Routine not found");
  }

  if (parsed.data.days) {
    await assertTemplatesOwned(
      user.id,
      parsed.data.days.map((d) => (d.isRestDay ? null : d.templateId)),
    );
  }

  const routine = await db.$transaction(async (tx) => {
    if (parsed.data.days) {
      await tx.routineDay.deleteMany({ where: { routineId: id } });
      await tx.routineDay.createMany({
        data: parsed.data.days!.map((day, index) => ({
          routineId: id,
          dayOfWeek: day.dayOfWeek,
          templateId: day.isRestDay ? null : (day.templateId ?? null),
          isRestDay: day.isRestDay ?? false,
          order: index,
        })),
      });
    }

    return tx.weeklyRoutine.update({
      where: { id },
      data: {
        name: parsed.data.name,
        startDay: parsed.data.startDay,
        summaryDay: parsed.data.summaryDay,
      },
      include: {
        days: {
          include: {
            workoutTemplate: { select: { id: true, name: true } },
          },
          orderBy: { order: "asc" },
        },
      },
    });
  });

  return NextResponse.json(routine);
});

export const DELETE = withApi(async (_request, { params }) => {
  const { id } = await params;
  const user = await getCurrentUser();

  const existing = await db.weeklyRoutine.findFirst({
    where: { id, userId: user.id },
  });
  if (!existing) {
    throw new NotFoundError("Routine not found");
  }

  await db.weeklyRoutine.delete({ where: { id } });

  return NextResponse.json({ success: true });
});
