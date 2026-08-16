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

export const GET = withApi(async (request) => {
  const user = await getCurrentUser();
  const { searchParams } = new URL(request.url);
  const range = searchParams.get("range") ?? "30d";

  const startDate = getStartDate(range);

  const [weightLogs, measurements] = await Promise.all([
    db.weightLog.findMany({
      where: {
        userId: user.id,
        loggedAt: { gte: startDate },
      },
      orderBy: { loggedAt: "asc" },
      take: 200,
    }),
    db.bodyMeasurement.findMany({
      where: {
        userId: user.id,
        loggedAt: { gte: startDate },
      },
      orderBy: { loggedAt: "asc" },
      take: 200,
    }),
  ]);

  const weight = weightLogs.map((log) => ({
    loggedAt: log.loggedAt.toISOString(),
    weightKg: Number(log.weightKg),
  }));

  const measurementsData = measurements.map((m) => ({
    loggedAt: m.loggedAt.toISOString(),
    chestCm: m.chestCm ? Number(m.chestCm) : null,
    waistCm: m.waistCm ? Number(m.waistCm) : null,
    armsCm: m.armsCm ? Number(m.armsCm) : null,
    thighsCm: m.thighsCm ? Number(m.thighsCm) : null,
    shouldersCm: m.shouldersCm ? Number(m.shouldersCm) : null,
  }));

  return NextResponse.json({
    weight,
    measurements: measurementsData,
  });
});
