import { NextResponse } from "next/server";
import { z } from "zod";

import { db } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";

const createSessionSchema = z.object({
  templateId: z.string().trim().min(1).optional(),
  name: z.string().trim().min(1).optional(),
});

export async function GET() {
  const user = await getCurrentUser();

  const sessions = await db.workoutSession.findMany({
    where: { userId: user.id },
    orderBy: { startedAt: "desc" },
    include: {
      workoutExercises: {
        include: {
          exercise: true,
          sets: {
            orderBy: { order: "asc" },
          },
        },
        orderBy: { order: "asc" },
      },
    },
  });

  return NextResponse.json(sessions);
}

export async function POST(request: Request) {
  try {
    const payload = await request.json();
    const parsed = createSessionSchema.safeParse(payload);

    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.flatten().fieldErrors },
        { status: 400 },
      );
    }

    const user = await getCurrentUser();

    const templateId = parsed.data.templateId;
    let sessionName = parsed.data.name ?? "Workout";

    const session = await db.workoutSession.create({
      data: {
        userId: user.id,
        name: sessionName,
        templateId: templateId ?? null,
        status: "IN_PROGRESS",
      },
    });

    if (templateId) {
      const template = await db.workoutTemplate.findUnique({
        where: { id: templateId },
        include: {
          templateExercises: {
            include: { exercise: true },
            orderBy: { order: "asc" },
          },
        },
      });

      if (template) {
        sessionName = template.name;
        await db.workoutSession.update({
          where: { id: session.id },
          data: { name: template.name },
        });

        await Promise.all(
          template.templateExercises.map((templateExercise, index) =>
            db.workoutExercise.create({
              data: {
                sessionId: session.id,
                exerciseId: templateExercise.exerciseId,
                order: templateExercise.order ?? index + 1,
                notes: templateExercise.notes ?? null,
              },
            }),
          ),
        );
      }
    }

    const populatedSession = await db.workoutSession.findUniqueOrThrow({
      where: { id: session.id },
      include: {
        workoutExercises: {
          include: {
            exercise: true,
            sets: {
              orderBy: { order: "asc" },
            },
          },
          orderBy: { order: "asc" },
        },
      },
    });

    return NextResponse.json(populatedSession, { status: 201 });
  } catch (error) {
    console.error("Failed to create workout session", error);
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Unknown error" },
      { status: 500 },
    );
  }
}
