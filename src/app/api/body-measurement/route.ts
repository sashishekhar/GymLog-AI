import { NextResponse } from "next/server";

import { db } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";
import { bodyMeasurementSchema } from "@/lib/schemas";
import { withApi, NotFoundError, ValidationError } from "@/lib/api-helpers";

export const GET = withApi(async () => {
  const user = await getCurrentUser();

  const bodyMeasurements = await db.bodyMeasurement.findMany({
    where: {
      userId: user.id,
    },
    orderBy: {
      loggedAt: "desc",
    },
  });

  return NextResponse.json(bodyMeasurements);
});

export const POST = withApi(async (request) => {
  const user = await getCurrentUser();
  const body = await request.json();

  const validatedFields = bodyMeasurementSchema.safeParse(body);

  if (!validatedFields.success) {
    return NextResponse.json(
      { error: validatedFields.error.flatten().fieldErrors },
      { status: 400 },
    );
  }

  const { chestCm, waistCm, armsCm, thighsCm, shouldersCm, loggedAt, notes } =
    validatedFields.data;
  const parsedDate = new Date(loggedAt);

  if (Number.isNaN(parsedDate.getTime())) {
    throw new ValidationError("Invalid date");
  }

  const newBodyMeasurement = await db.bodyMeasurement.create({
    data: {
      userId: user.id,
      chestCm,
      waistCm,
      armsCm,
      thighsCm,
      shouldersCm,
      loggedAt: parsedDate,
      notes: notes ?? null,
    },
  });

  return NextResponse.json(newBodyMeasurement, { status: 201 });
});

/** DELETE ?id= — remove a mistyped entry. Scoped to the owner: a foreign id
 *  deletes nothing and returns 404. */
export const DELETE = withApi(async (request) => {
  const user = await getCurrentUser();
  const id = new URL(request.url).searchParams.get("id");
  if (!id) throw new ValidationError("Entry ID is required");

  const { count } = await db.bodyMeasurement.deleteMany({
    where: { id, userId: user.id },
  });
  if (count === 0) throw new NotFoundError("Entry not found");
  return NextResponse.json({ success: true });
});
