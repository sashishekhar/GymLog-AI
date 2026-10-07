import { NextResponse } from "next/server";

import { db } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";
import { withApi } from "@/lib/api-helpers";
import {
  daysInRange,
  parseAnalyticsParams,
  startOfWeek,
  weekKey,
  weekKeysBetween,
} from "@/lib/analytics-time";
import {
  ANALYTICS_ROW_LIMIT,
  completedSessionsWhere,
  sessionDate,
} from "@/lib/analytics-server";
import type { ConsistencyPayload, WeekActivity } from "@/lib/analytics-types";

export const GET = withApi(async (request) => {
  const user = await getCurrentUser();
  const { tz, now, start } = parseAnalyticsParams(request);

  // Weeks are whole Monday–Sunday weeks, so fetch from the Monday of the
  // range's first week — otherwise that week looks emptier than it was.
  const fetchFrom = start ? startOfWeek(start, tz) : null;

  const [sessions, routine] = await Promise.all([
    db.workoutSession.findMany({
      where: completedSessionsWhere(user.id, fetchFrom),
      select: { completedAt: true, startedAt: true },
      orderBy: { startedAt: "desc" },
      take: ANALYTICS_ROW_LIMIT,
    }),
    db.weeklyRoutine.findFirst({
      where: { userId: user.id, isActive: true },
      select: { days: { select: { isRestDay: true, templateId: true } } },
    }),
  ]);

  const dates = sessions.map(sessionDate);
  // "All time" starts at the first workout — not 1970, which used to produce
  // ~2,900 empty weeks and a sessions-per-week of 0.0.
  const rangeFrom = start ?? (dates.length ? dates[dates.length - 1] : now);

  const sessionsByWeek = new Map<string, number>();
  for (const date of dates) {
    const key = weekKey(date, tz);
    sessionsByWeek.set(key, (sessionsByWeek.get(key) ?? 0) + 1);
  }

  const currentWeek = weekKey(now, tz);
  const weeklyActivity: WeekActivity[] = weekKeysBetween(
    rangeFrom,
    now,
    tz,
  ).map((week) => ({
    week,
    sessions: sessionsByWeek.get(week) ?? 0,
    isCurrent: week === currentWeek,
  }));

  // Streaks, in weeks. The current week only counts once it has a workout;
  // an empty current week is "not yet", not a broken streak — otherwise
  // every streak resets to 0 on Monday morning.
  let longestStreak = 0;
  let run = 0;
  for (const w of weeklyActivity) {
    run = w.sessions > 0 ? run + 1 : w.isCurrent ? run : 0;
    longestStreak = Math.max(longestStreak, run);
  }
  let currentStreak = 0;
  for (let i = weeklyActivity.length - 1; i >= 0; i--) {
    const w = weeklyActivity[i];
    if (w.sessions > 0) currentStreak++;
    else if (!w.isCurrent) break;
  }

  // Adherence against the active routine, over FULL weeks only (the current
  // week isn't over). Each week's credit is capped at the plan, so three
  // sessions one week don't excuse zero the next. The old version divided
  // raw totals and could report 140%.
  const plannedPerWeek = routine
    ? routine.days.filter((d) => !d.isRestDay && d.templateId).length
    : null;
  const fullWeeks = weeklyActivity.filter((w) => !w.isCurrent);
  const adherenceRate =
    plannedPerWeek && fullWeeks.length > 0
      ? Math.round(
          (fullWeeks.reduce(
            (acc, w) => acc + Math.min(w.sessions, plannedPerWeek),
            0,
          ) /
            (plannedPerWeek * fullWeeks.length)) *
            100,
        )
      : null;

  const inRange = start ? dates.filter((d) => d >= start).length : dates.length;
  const sessionsPerWeek = inRange / (daysInRange(rangeFrom, now, tz) / 7);

  return NextResponse.json({
    completedSessions: inRange,
    sessionsPerWeek: Math.round(sessionsPerWeek * 10) / 10,
    currentStreak,
    longestStreak,
    plannedPerWeek: plannedPerWeek || null,
    adherenceRate,
    weeklyActivity,
  } satisfies ConsistencyPayload);
});
