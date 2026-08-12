import { NextResponse } from "next/server";

import { db } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";
import { withApi } from "@/lib/api-helpers";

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

  return NextResponse.json({
    hasRoutine: true,
    routine: { id: activeRoutine.id, name: activeRoutine.name },
    isRestDay: false,
    isSummaryDay,
    template: {
      id: todayDay.workoutTemplate.id,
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
