import { NextResponse } from "next/server";

import { db } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";
import { withApi } from "@/lib/api-helpers";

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

function getWeeksInRange(startDate: Date, endDate: Date): string[] {
  const weeks: string[] = [];
  const current = new Date(startDate);
  current.setHours(0, 0, 0, 0);
  while (current <= endDate) {
    weeks.push(formatWeek(current));
    current.setDate(current.getDate() + 7);
  }
  return weeks;
}

export const GET = withApi(async (request) => {
  const user = await getCurrentUser();
  const { searchParams } = new URL(request.url);
  const range = searchParams.get("range") ?? "30d";

  const startDate = getStartDate(range);
  const now = new Date();

  const [sessions, routine] = await Promise.all([
    db.workoutSession.findMany({
      where: {
        userId: user.id,
        OR: [
          { startedAt: { gte: startDate } },
          { completedAt: { gte: startDate } },
        ],
        status: "COMPLETED",
      },
      orderBy: { startedAt: "asc" },
      take: 500,
    }),
    db.weeklyRoutine.findFirst({
      where: { userId: user.id, isActive: true },
      include: { days: true },
    }),
  ]);

  const sessionsByWeek = new Map<string, number>();
  sessions.forEach((session) => {
    const completedAt = session.completedAt ?? session.startedAt;
    const weekKey = formatWeek(completedAt);
    sessionsByWeek.set(weekKey, (sessionsByWeek.get(weekKey) ?? 0) + 1);
  });

  const allWeeks = getWeeksInRange(startDate, now);
  const weeklyActivity = allWeeks.map((week) => ({
    week,
    sessions: sessionsByWeek.get(week) ?? 0,
    planned: 0,
  }));

  let plannedTotal = 0;
  if (routine) {
    const activeDays = routine.days.filter((d) => !d.isRestDay).length;
    weeklyActivity.forEach((w) => {
      w.planned = activeDays;
      plannedTotal += activeDays;
    });
  }

  const totalSessions = sessions.length;
  const weeksWithData = allWeeks.length || 1;
  const sessionsPerWeek = totalSessions / weeksWithData;

  let currentStreak = 0;
  let longestStreak = 0;
  let tempStreak = 0;

  for (let i = allWeeks.length - 1; i >= 0; i--) {
    const week = allWeeks[i];
    const sessionsInWeek = sessionsByWeek.get(week) ?? 0;
    if (sessionsInWeek > 0) {
      tempStreak++;
      if (i === allWeeks.length - 1) currentStreak = tempStreak;
    } else {
      longestStreak = Math.max(longestStreak, tempStreak);
      tempStreak = 0;
    }
  }
  longestStreak = Math.max(longestStreak, tempStreak);

  const adherenceRate =
    plannedTotal > 0 ? Math.round((totalSessions / plannedTotal) * 100) : null;

  return NextResponse.json({
    sessionsPerWeek: Math.round(sessionsPerWeek * 10) / 10,
    currentStreak,
    longestStreak,
    adherenceRate,
    weeklyActivity,
  });
});
