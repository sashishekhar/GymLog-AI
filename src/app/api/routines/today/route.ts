import { NextResponse } from "next/server";

import { db } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";
import { withApi } from "@/lib/api-helpers";
import { toLocalDateKey } from "@/lib/utils";

const DAY_NAMES = [
  "SUNDAY",
  "MONDAY",
  "TUESDAY",
  "WEDNESDAY",
  "THURSDAY",
  "FRIDAY",
  "SATURDAY",
] as const;

export const GET = withApi(async () => {
  const user = await getCurrentUser();

  const activeRoutine = await db.weeklyRoutine.findFirst({
    where: { userId: user.id, isActive: true },
    include: {
      days: {
        include: {
          workoutTemplate: {
            include: {
              templateExercises: {
                include: { exercise: true },
                orderBy: { order: "asc" },
              },
            },
          },
        },
        orderBy: { order: "asc" },
      },
    },
  });

  if (!activeRoutine) {
    return NextResponse.json({ hasRoutine: false });
  }

  const todayIndex = new Date().getDay(); // 0=Sun, 1=Mon, ...
  const todayName = DAY_NAMES[todayIndex];
  const todayDay = activeRoutine.days.find((d) => d.dayOfWeek === todayName);

  const isSummaryDay = activeRoutine.summaryDay === todayName;

  if (!todayDay) {
    return NextResponse.json({
      hasRoutine: true,
      routine: { id: activeRoutine.id, name: activeRoutine.name },
      isRestDay: false,
      isSummaryDay,
      template: null,
      message: "No workout scheduled for today.",
    });
  }

  if (todayDay.isRestDay) {
    return NextResponse.json({
      hasRoutine: true,
      routine: { id: activeRoutine.id, name: activeRoutine.name },
      isRestDay: true,
      isSummaryDay,
      template: null,
      message: isSummaryDay
        ? "Rest day — check your weekly summary below."
        : "Rest day. Time to recover!",
    });
  }

  if (!todayDay.workoutTemplate) {
    return NextResponse.json({
      hasRoutine: true,
      routine: { id: activeRoutine.id, name: activeRoutine.name },
      isRestDay: false,
      isSummaryDay,
      template: null,
      message: "No template assigned for today.",
    });
  }

  const templateId = todayDay.workoutTemplate.id;
  const todayKey = toLocalDateKey(new Date());

  // A session "counts" for today's card if it targets this template and was
  // either finished today or is still in progress/paused. Surfacing this lets
  // the dashboard switch the card from "Start workout" to "Done"/"Resume" once
  // the workout is actually logged — the route must report it because the
  // client can't reliably tell which session maps to today's template.
  const todaysSession = await db.workoutSession.findFirst({
    where: {
      userId: user.id,
      templateId,
      OR: [
        {
          status: "COMPLETED",
          completedAt: { gte: new Date(`${todayKey}T00:00:00`) },
        },
        { status: { in: ["IN_PROGRESS", "PAUSED"] } },
      ],
    },
    orderBy: { startedAt: "desc" },
    select: { id: true, status: true },
  });

  const isCompleted = todaysSession?.status === "COMPLETED";

  return NextResponse.json({
    hasRoutine: true,
    routine: { id: activeRoutine.id, name: activeRoutine.name },
    isRestDay: false,
    isSummaryDay,
    isCompleted,
    template: {
      id: templateId,
      name: todayDay.workoutTemplate.name,
      description: todayDay.workoutTemplate.description,
      exercises: todayDay.workoutTemplate.templateExercises.map((te) => ({
        exerciseId: te.exercise.id,
        exerciseName: te.exercise.name,
        primaryMuscleGroup: te.exercise.primaryMuscleGroup,
        targetSets: te.targetSets,
        targetRepsMin: te.targetRepsMin,
        targetRepsMax: te.targetRepsMax,
      })),
    },
  });
});
