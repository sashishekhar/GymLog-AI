import { NextResponse } from "next/server";
import { z } from "zod";

import { db } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";

const dayOfWeekEnum = z.enum(["MONDAY", "TUESDAY", "WEDNESDAY", "THURSDAY", "FRIDAY", "SATURDAY", "SUNDAY"]);

const routineDaySchema = z.object({
  dayOfWeek: dayOfWeekEnum,
  templateId: z.string().trim().min(1).optional().nullable(),
  isRestDay: z.boolean().optional(),
});

const updateRoutineSchema = z.object({
  name: z.string().trim().min(1).optional(),
  startDay: dayOfWeekEnum.optional(),
  summaryDay: dayOfWeekEnum.optional(),
  days: z.array(routineDaySchema).optional(),
});

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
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
      return NextResponse.json({ error: "Routine not found" }, { status: 404 });
    }

    return NextResponse.json(routine);
  } catch (error) {
    console.error("[ROUTINES_GET]", error);
    return NextResponse.json({ error: "Failed to load routine" }, { status: 500 });
  }
}

export async function PUT(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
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
      return NextResponse.json({ error: "Routine not found" }, { status: 404 });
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
  } catch (error) {
    console.error("[ROUTINES_UPDATE]", error);
    return NextResponse.json({ error: "Failed to update routine" }, { status: 500 });
  }
}

export async function DELETE(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const { id } = await params;
    const user = await getCurrentUser();

    const existing = await db.weeklyRoutine.findFirst({
      where: { id, userId: user.id },
    });
    if (!existing) {
      return NextResponse.json({ error: "Routine not found" }, { status: 404 });
    }

    await db.weeklyRoutine.delete({ where: { id } });

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("[ROUTINES_DELETE]", error);
    return NextResponse.json({ error: "Failed to delete routine" }, { status: 500 });
  }
}