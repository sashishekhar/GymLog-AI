import { NextResponse } from "next/server";

import { db } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";
import {
  withApi,
  ConflictError,
  NotFoundError,
  ValidationError,
} from "@/lib/api-helpers";
import { injurySchema } from "@/lib/schemas";
import { REGION_LABELS } from "@/lib/injuries";

/** GET /api/injuries — the user's active injuries (oldest first). */
export const GET = withApi(async () => {
  const user = await getCurrentUser();
  const injuries = await db.injury.findMany({
    where: { userId: user.id, resolvedAt: null },
    orderBy: { createdAt: "asc" },
  });
  return NextResponse.json(injuries);
});

/** POST /api/injuries — flag an area. One active injury per area. */
export const POST = withApi(async (request) => {
  const user = await getCurrentUser();
  const parsed = injurySchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.flatten().fieldErrors },
      { status: 400 },
    );
  }

  const existing = await db.injury.findFirst({
    where: { userId: user.id, region: parsed.data.region, resolvedAt: null },
    select: { id: true },
  });
  if (existing) {
    throw new ConflictError(
      `${REGION_LABELS[parsed.data.region]} is already in your injury profile.`,
    );
  }

  const injury = await db.injury.create({
    data: {
      userId: user.id,
      region: parsed.data.region,
      note: parsed.data.note || null,
    },
  });
  return NextResponse.json(injury, { status: 201 });
});

/** DELETE /api/injuries?id= — mark it healed. Kept (resolved) for history;
 *  workouts started from now on use the original exercises again. */
export const DELETE = withApi(async (request) => {
  const user = await getCurrentUser();
  const id = new URL(request.url).searchParams.get("id");
  if (!id) throw new ValidationError("Injury ID is required");

  const { count } = await db.injury.updateMany({
    where: { id, userId: user.id, resolvedAt: null },
    data: { resolvedAt: new Date() },
  });
  if (count === 0) throw new NotFoundError("Injury not found");
  return NextResponse.json({ success: true });
});
