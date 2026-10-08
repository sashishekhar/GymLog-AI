import { NextResponse } from "next/server";

import { db } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";
import { weightLogSchema } from "@/lib/schemas";
import { withApi, NotFoundError, ValidationError } from "@/lib/api-helpers";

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

/** DELETE ?id= — remove a mistyped entry. Scoped to the owner: a foreign id
 *  deletes nothing and returns 404. */
export const DELETE = withApi(async (request) => {
  const user = await getCurrentUser();
  const id = new URL(request.url).searchParams.get("id");
  if (!id) throw new ValidationError("Entry ID is required");

  const { count } = await db.weightLog.deleteMany({
    where: { id, userId: user.id },
  });
  if (count === 0) throw new NotFoundError("Entry not found");
  return NextResponse.json({ success: true });
});
