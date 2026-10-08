import { NextResponse } from "next/server";

import { db } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";
import {
  withApi,
  ConflictError,
  NotFoundError,
  ValidationError,
} from "@/lib/api-helpers";
import { deloadSchema } from "@/lib/schemas";
import { deloadEndDate, overlaps } from "@/lib/deload";
import { dayKey, parseDateKey, requestTz } from "@/lib/user-time";

/** GET /api/deloads?tz= — current and upcoming deloads (by the user's date). */
export const GET = withApi(async (request) => {
  const user = await getCurrentUser();
  const today = dayKey(new Date(), requestTz(request));
  const deloads = await db.deload.findMany({
    where: { userId: user.id, endDate: { gte: today } },
    orderBy: { startDate: "asc" },
  });
  return NextResponse.json(deloads);
});

/** POST /api/deloads?tz= — schedule one. Must start today or later and not
 *  overlap another deload. */
export const POST = withApi(async (request) => {
  const user = await getCurrentUser();
  const parsed = deloadSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.flatten().fieldErrors },
      { status: 400 },
    );
  }

  const startDate = parseDateKey(parsed.data.startDate);
  if (!startDate) throw new ValidationError("That date doesn't exist.");
  const today = dayKey(new Date(), requestTz(request));
  if (startDate < today) {
    throw new ValidationError("A deload can't start in the past.");
  }
  const endDate = deloadEndDate(startDate, parsed.data.weeks);

  const upcoming = await db.deload.findMany({
    where: { userId: user.id, endDate: { gte: today } },
    select: { startDate: true, endDate: true },
  });
  if (upcoming.some((d) => overlaps(d, { startDate, endDate }))) {
    throw new ConflictError("That overlaps a deload you already scheduled.");
  }

  const deload = await db.deload.create({
    data: {
      userId: user.id,
      startDate,
      endDate,
      volumeCut: parsed.data.volumeCut,
      intensityCut: parsed.data.intensityCut,
    },
  });
  return NextResponse.json(deload, { status: 201 });
});

/** DELETE /api/deloads?id= — cancel it. Workouts already started keep their
 *  deload targets; new ones go back to the normal plan. */
export const DELETE = withApi(async (request) => {
  const user = await getCurrentUser();
  const id = new URL(request.url).searchParams.get("id");
  if (!id) throw new ValidationError("Deload ID is required");

  const { count } = await db.deload.deleteMany({
    where: { id, userId: user.id },
  });
  if (count === 0) throw new NotFoundError("Deload not found");
  return NextResponse.json({ success: true });
});
