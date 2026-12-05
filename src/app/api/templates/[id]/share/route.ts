import { NextResponse } from "next/server";

import { db } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";
import { withApi, isUniqueViolation, NotFoundError } from "@/lib/api-helpers";
import { assertNotDemo } from "@/lib/demo/restrictions";
import { newShareCode } from "@/lib/template-import";

/**
 * POST /api/templates/<id>/share — turns the share link on (or returns the
 * existing one, so tapping Share twice never changes a link already sent).
 */
export const POST = withApi(async (_request, { params }) => {
  const { id } = await params;
  const user = await getCurrentUser();
  assertNotDemo(user);

  const template = await db.workoutTemplate.findFirst({
    where: { id, userId: user.id },
    select: { id: true, shareCode: true },
  });
  if (!template) throw new NotFoundError("Template not found");
  if (template.shareCode) {
    return NextResponse.json({ shareCode: template.shareCode });
  }

  // A 72-bit collision is practically impossible; retry once anyway rather
  // than surface a 409 for it.
  for (let attempt = 0; ; attempt++) {
    try {
      const updated = await db.workoutTemplate.update({
        where: { id: template.id },
        data: { shareCode: newShareCode() },
        select: { shareCode: true },
      });
      return NextResponse.json(updated, { status: 201 });
    } catch (error) {
      if (attempt > 0 || !isUniqueViolation(error)) throw error;
    }
  }
});

/**
 * DELETE /api/templates/<id>/share — turns the link off. Copies people
 * already imported are theirs and stay.
 */
export const DELETE = withApi(async (_request, { params }) => {
  const { id } = await params;
  const user = await getCurrentUser();

  const { count } = await db.workoutTemplate.updateMany({
    where: { id, userId: user.id },
    data: { shareCode: null },
  });
  if (count === 0) throw new NotFoundError("Template not found");

  return NextResponse.json({ success: true });
});
