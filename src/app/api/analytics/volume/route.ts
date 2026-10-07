import { NextResponse } from "next/server";

import { db } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";
import { withApi } from "@/lib/api-helpers";
import { isWorkingSet, workingSetVolume } from "@/lib/training";
import {
  dayKey,
  dayKeysBetween,
  monthKey,
  monthKeysBetween,
  parseAnalyticsParams,
  weekKey,
  weekKeysBetween,
} from "@/lib/analytics-time";
import {
  ANALYTICS_ROW_LIMIT,
  completedSessionsWhere,
  sessionDate,
} from "@/lib/analytics-server";
import type { Bucket, VolumePayload } from "@/lib/analytics-types";

export const GET = withApi(async (request) => {
  const user = await getCurrentUser();
  const { range, tz, now, start } = parseAnalyticsParams(request);

  const sessions = await db.workoutSession.findMany({
    where: completedSessionsWhere(user.id, start),
    select: {
      completedAt: true,
      startedAt: true,
      workoutExercises: {
        select: {
          sets: {
            select: {
              weightKg: true,
              reps: true,
              durationSeconds: true,
              isWarmup: true,
            },
          },
        },
      },
    },
    orderBy: { startedAt: "desc" },
    take: ANALYTICS_ROW_LIMIT,
  });

  // One bar per day for a week, per week up to a quarter, per month beyond.
  const bucket: Bucket =
    range === "7d"
      ? "day"
      : range === "30d" || range === "90d"
        ? "week"
        : "month";
  const keyOf =
    bucket === "day" ? dayKey : bucket === "week" ? weekKey : monthKey;
  const keysBetween =
    bucket === "day"
      ? dayKeysBetween
      : bucket === "week"
        ? weekKeysBetween
        : monthKeysBetween;

  const earliest = sessions.length
    ? sessionDate(sessions[sessions.length - 1])
    : now;
  const series = keysBetween(start ?? earliest, now, tz).map((key) => ({
    key,
    volume: 0,
    sessions: 0,
  }));
  const byKey = new Map(series.map((point) => [point.key, point]));

  let totalVolume = 0;
  let totalSets = 0;

  for (const session of sessions) {
    const sets = session.workoutExercises.flatMap((we) => we.sets);
    const volume = workingSetVolume(sets);
    totalVolume += volume;
    totalSets += sets.filter(isWorkingSet).length;

    const point = byKey.get(keyOf(sessionDate(session), tz));
    if (point) {
      point.volume += volume;
      point.sessions += 1;
    }
  }

  for (const point of series) point.volume = Math.round(point.volume);

  return NextResponse.json({
    bucket,
    series,
    currentKey: keyOf(now, tz),
    totalVolume: Math.round(totalVolume),
    totalSets,
    completedSessions: sessions.length,
  } satisfies VolumePayload);
});
