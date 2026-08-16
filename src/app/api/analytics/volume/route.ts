import { NextResponse } from "next/server";

import { db } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";
import { getSessionVolume } from "@/lib/training";
import { withApi } from "@/lib/api-helpers";

function formatWeek(date: Date) {
  const year = date.getFullYear();
  const week = Math.ceil(
    ((date.getTime() - new Date(year, 0, 1).getTime()) / 86400000 +
      new Date(year, 0, 1).getDay() +
      1) /
      7,
  );
  return `${year}-W${week.toString().padStart(2, "0")}`;
}

function formatMonth(date: Date) {
  return date.toISOString().slice(0, 7);
}

function getStartDate(range: string): Date {
  const now = new Date();
  switch (range) {
    case "7d":
      now.setDate(now.getDate() - 7);
      break;
    case "30d":
      now.setDate(now.getDate() - 30);
      break;
    case "90d":
      now.setDate(now.getDate() - 90);
      break;
    case "1y":
      now.setFullYear(now.getFullYear() - 1);
      break;
    case "all":
    default:
      return new Date(0);
  }
  return now;
}

export const GET = withApi(async (request) => {
  const user = await getCurrentUser();
  const { searchParams } = new URL(request.url);
  const range = searchParams.get("range") ?? "30d";

  const startDate = getStartDate(range);

  const sessions = await db.workoutSession.findMany({
    where: {
      userId: user.id,
      OR: [
        { startedAt: { gte: startDate } },
        { completedAt: { gte: startDate } },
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

  const weeklyVolumeByWeek = new Map<string, number>();
  const monthlyVolumeByMonth = new Map<string, number>();

  sessions.forEach((session) => {
    const completedAt = session.completedAt ?? session.startedAt;
    const weekKey = formatWeek(completedAt);
    const monthKey = formatMonth(completedAt);
    const volume = getSessionVolume(session);

    weeklyVolumeByWeek.set(
      weekKey,
      (weeklyVolumeByWeek.get(weekKey) ?? 0) + volume,
    );

    monthlyVolumeByMonth.set(
      monthKey,
      (monthlyVolumeByMonth.get(monthKey) ?? 0) + volume,
    );
  });

  const weeklyTrend = Array.from(weeklyVolumeByWeek.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([week, volume]) => ({ week, volume }));

  const monthlyTrend = Array.from(monthlyVolumeByMonth.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([month, volume]) => ({ month, volume }));

  const totalVolume = sessions.reduce(
    (acc, session) => acc + getSessionVolume(session),
    0,
  );

  return NextResponse.json({
    weeklyTrend,
    monthlyTrend,
    totalVolume,
    completedSessions: sessions.length,
  });
});
