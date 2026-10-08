import { NextResponse } from "next/server";

import { db } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";
import { withApi } from "@/lib/api-helpers";
import { dayKey, dayWindow, requestTz, weekdayName } from "@/lib/user-time";

/**
 * GET /api/routines/today?tz=<offset> — today's planned workout. "Today" is
 * the USER'S weekday and date (from `tz`), not the server's: on a UTC host
 * an Indian user used to see yesterday's workout until 05:30.
 */
export const GET = withApi(async (request) => {
  const user = await getCurrentUser();
  const tz = requestTz(request);
  const now = new Date();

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

  // A deload scheduled for today, shown on the dashboard's agenda card.
  const todayKey = dayKey(now, tz);
  const deloadRow = await db.deload.findFirst({
    where: {
      userId: user.id,
      startDate: { lte: todayKey },
      endDate: { gte: todayKey },
    },
    select: { volumeCut: true, intensityCut: true, endDate: true },
  });
  const deload = deloadRow ?? null;

  if (!activeRoutine) {
    return NextResponse.json({ hasRoutine: false, deload });
  }

  const todayName = weekdayName(now, tz);
  const todayDay = activeRoutine.days.find((d) => d.dayOfWeek === todayName);

  const isSummaryDay = activeRoutine.summaryDay === todayName;

  if (!todayDay) {
    return NextResponse.json({
      hasRoutine: true,
      deload,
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
      deload,
      routine: { id: activeRoutine.id, name: activeRoutine.name },
      isRestDay: true,
      isSummaryDay,
      template: null,
      message: isSummaryDay
        ? "Rest day — check your weekly summary below."
        : "Rest day. Time to recover!",
    });
  }

  // Defense in depth: never surface a template the user doesn't own (routine
  // days are validated on write, but older rows predate that check).
  if (todayDay.workoutTemplate && todayDay.workoutTemplate.userId !== user.id) {
    todayDay.workoutTemplate = null;
  }

  if (!todayDay.workoutTemplate) {
    return NextResponse.json({
      hasRoutine: true,
      deload,
      routine: { id: activeRoutine.id, name: activeRoutine.name },
      isRestDay: false,
      isSummaryDay,
      template: null,
      message: "No template assigned for today.",
    });
  }

  const templateId = todayDay.workoutTemplate.id;
  const { start: todayStart } = dayWindow(todayKey, tz);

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
          completedAt: { gte: todayStart },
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
    deload,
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
