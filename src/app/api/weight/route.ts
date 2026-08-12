import { NextResponse } from "next/server";

import { db } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";
import { weightLogSchema } from "@/lib/schemas";
import { withApi, ValidationError } from "@/lib/api-helpers";

export const GET = withApi(async () => {
  const user = await getCurrentUser();

  const weightLogs = await db.weightLog.findMany({
    where: {
      userId: user.id,
    },
    orderBy: {
      loggedAt: "desc",
    },
  });

  return NextResponse.json(weightLogs);
});

export const POST = withApi(async (request) => {
  const user = await getCurrentUser();
  const body = await request.json();
  const parsed = weightLogSchema.safeParse(body);

  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.flatten().fieldErrors },
      { status: 400 },
    );
  }

  const parsedDate = new Date(parsed.data.loggedAt);

  if (Number.isNaN(parsedDate.getTime())) {
    throw new ValidationError("Invalid date");
  }

  const newWeightLog = await db.weightLog.create({
    data: {
      userId: user.id,
      weightKg: parsed.data.weightKg,
      loggedAt: parsedDate,
      notes: parsed.data.notes ?? null,
    },
  });

  return NextResponse.json(newWeightLog, { status: 201 });
});
