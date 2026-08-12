import { NextResponse } from "next/server";

import { db } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";
import { getSessionVolume } from "@/lib/training";
import { withApi } from "@/lib/api-helpers";

function formatDay(date: Date) {
  return date.toISOString().slice(0, 10);
}

function formatMonth(date: Date) {
  return date.toISOString().slice(0, 7);
}

export const GET = withApi(async () => {
  const user = await getCurrentUser();

  // Bound the row-heavy query to the most recent 12 months / 500 sessions
  // (the weekly + monthly trend windows only reach back 7 days / 6 months).
  // The OR bound matches how the trends attribute sessions (by completion
  // time), so a session started long ago but completed recently still counts.
  // completedSessions and totalVolume both derive from THIS bounded set, so
  // the two headline stats stay internally consistent.
  const oneYearAgo = new Date();
  oneYearAgo.setFullYear(oneYearAgo.getFullYear() - 1);

  const sessions = await db.workoutSession.findMany({
    where: {
      userId: user.id,
      OR: [
        { startedAt: { gte: oneYearAgo } },
        { completedAt: { gte: oneYearAgo } },
      ],
    },
    include: {
      workoutExercises: {
        include: {
          exercise: true,
          sets: true,
        },
      },
    },
    orderBy: { startedAt: "desc" },
    take: 500,
  });

  const weightLogs = await db.weightLog.findMany({
    where: { userId: user.id },
    orderBy: { loggedAt: "desc" },
    take: 10,
  });

  const measurements = await db.bodyMeasurement.findMany({
    where: { userId: user.id },
    orderBy: { loggedAt: "desc" },
    take: 10,
  });

  const weeklyVolumeByDay = new Map<string, number>();
  const monthlyVolumeByMonth = new Map<string, number>();
  const exerciseFrequency = new Map<string, number>();

  const now = new Date();
  const weekStart = new Date(now);
  weekStart.setDate(now.getDate() - 6);
  weekStart.setHours(0, 0, 0, 0);

  const recentSessions = sessions.filter((session) => {
    const completedAt = session.completedAt ?? session.startedAt;
    return completedAt >= weekStart;
  });

  recentSessions.forEach((session) => {
    const completedAt = session.completedAt ?? session.startedAt;
    const dayKey = formatDay(completedAt);
    const dayVolume = getSessionVolume(session);

    weeklyVolumeByDay.set(
      dayKey,
      (weeklyVolumeByDay.get(dayKey) ?? 0) + dayVolume,
    );
  });

  sessions.forEach((session) => {
    const completedAt = session.completedAt ?? session.startedAt;
    const monthKey = formatMonth(completedAt);
    const monthVolume = getSessionVolume(session);

    monthlyVolumeByMonth.set(
      monthKey,
      (monthlyVolumeByMonth.get(monthKey) ?? 0) + monthVolume,
    );

    session.workoutExercises.forEach((workoutExercise) => {
      const name = workoutExercise.exercise?.name ?? "Unknown";
      exerciseFrequency.set(name, (exerciseFrequency.get(name) ?? 0) + 1);
    });
  });

  const weeklyTrend = Array.from({ length: 7 }, (_, index) => {
    const date = new Date(now);
    date.setDate(now.getDate() - (6 - index));
    const key = formatDay(date);
    return {
      label: date.toLocaleDateString(undefined, { weekday: "short" }),
      volume: weeklyVolumeByDay.get(key) ?? 0,
    };
  });

  const monthlyTrend = Array.from(monthlyVolumeByMonth.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .slice(-6)
    .map(([month, volume]) => ({
      label: month,
      volume,
    }));

  const topExercises = Array.from(exerciseFrequency.entries())
    .sort(([, a], [, b]) => b - a)
    .slice(0, 5)
    .map(([exercise, count]) => ({ exercise, count }));

  const latestWeight = weightLogs[0] ?? null;
  const latestMeasurement = measurements[0] ?? null;

  return NextResponse.json({
    completedSessions: sessions.length,
    weeklyTrend,
    monthlyTrend,
    topExercises,
    latestWeight,
    latestMeasurement,
    totalVolume: sessions.reduce(
      (acc, session) => acc + getSessionVolume(session),
      0,
    ),
  });
});
