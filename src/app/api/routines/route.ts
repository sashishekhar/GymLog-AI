import { NextResponse } from "next/server";

import { db } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";
import { createRoutineSchema } from "@/lib/schemas";
import { withApi } from "@/lib/api-helpers";
import { assertTemplatesOwned } from "@/lib/exercise-ownership";

export const GET = withApi(async () => {
  const user = await getCurrentUser();

  const routines = await db.weeklyRoutine.findMany({
    where: { userId: user.id },
    orderBy: { createdAt: "desc" },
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

  return NextResponse.json(routines);
});

export const POST = withApi(async (request) => {
  const user = await getCurrentUser();
  const payload = await request.json();
  const parsed = createRoutineSchema.safeParse(payload);

  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.flatten().fieldErrors },
      { status: 400 },
    );
  }

  await assertTemplatesOwned(
    user.id,
    parsed.data.days.map((d) => (d.isRestDay ? null : d.templateId)),
  );

  const routine = await db.weeklyRoutine.create({
    data: {
      userId: user.id,
      name: parsed.data.name,
      startDay: parsed.data.startDay,
      summaryDay: parsed.data.summaryDay,
      days: {
        create: parsed.data.days.map((day, index) => ({
          dayOfWeek: day.dayOfWeek,
          templateId: day.isRestDay ? null : (day.templateId ?? null),
          isRestDay: day.isRestDay ?? false,
          order: index,
        })),
      },
    },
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

  return NextResponse.json(routine, { status: 201 });
});
