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

const createRoutineSchema = z.object({
  name: z.string().trim().min(1, "Routine name is required"),
  startDay: dayOfWeekEnum.optional().default("MONDAY"),
  summaryDay: dayOfWeekEnum.optional().default("SUNDAY"),
  days: z.array(routineDaySchema).min(1),
});

export async function GET() {
  try {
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
  } catch (error) {
    console.error("[ROUTINES_LIST]", error);
    return NextResponse.json({ error: "Failed to load routines" }, { status: 500 });
  }
}

export async function POST(request: Request) {
  try {
    const user = await getCurrentUser();
    const payload = await request.json();
    const parsed = createRoutineSchema.safeParse(payload);

    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.flatten().fieldErrors },
        { status: 400 },
      );
    }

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
  } catch (error) {
    console.error("[ROUTINES_CREATE]", error);
    return NextResponse.json({ error: "Failed to create routine" }, { status: 500 });
  }
}