import { NextResponse } from "next/server";

import { db } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";
import { withApi } from "@/lib/api-helpers";
import { dayKey, parseAnalyticsParams } from "@/lib/analytics-time";
import { ANALYTICS_ROW_LIMIT } from "@/lib/analytics-server";
import type { BodyCompositionPayload } from "@/lib/analytics-types";

/** Decimal | null → number | null. `null` stays null; a real 0 stays 0. */
function cm(value: unknown): number | null {
  if (value === null || value === undefined) return null;
  const n = Number(value);
  return Number.isFinite(n) ? n : null;
}

export const GET = withApi(async (request) => {
  const user = await getCurrentUser();
  const { tz, start } = parseAnalyticsParams(request);
  const loggedAt = start ? { gte: start } : undefined;

  // Newest first + take, then reversed: if the cap is ever hit, it's the
  // oldest rows that drop off, not the latest weigh-in.
  const [weightLogs, measurements] = await Promise.all([
    db.weightLog.findMany({
      where: { userId: user.id, loggedAt },
      select: { loggedAt: true, weightKg: true },
      orderBy: { loggedAt: "desc" },
      take: ANALYTICS_ROW_LIMIT,
    }),
    db.bodyMeasurement.findMany({
      where: { userId: user.id, loggedAt },
      orderBy: { loggedAt: "desc" },
      take: ANALYTICS_ROW_LIMIT,
    }),
  ]);

  const weight = weightLogs.reverse().map((log) => ({
    loggedAt: log.loggedAt.toISOString(),
    day: dayKey(log.loggedAt, tz),
    weightKg: Number(log.weightKg),
  }));

  const measurementsData = measurements.reverse().map((m) => ({
    loggedAt: m.loggedAt.toISOString(),
    chestCm: cm(m.chestCm),
    waistCm: cm(m.waistCm),
    armsCm: cm(m.armsCm),
    thighsCm: cm(m.thighsCm),
    shouldersCm: cm(m.shouldersCm),
  }));

  return NextResponse.json({
    weight,
    measurements: measurementsData,
  } satisfies BodyCompositionPayload);
});
