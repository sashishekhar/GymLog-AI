import { NextResponse } from "next/server";

import { db } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";
import { withApi, isUniqueViolation, NotFoundError } from "@/lib/api-helpers";
import { assertNotDemo } from "@/lib/demo/restrictions";
import {
  newShareCode,
  routineProgram,
  ROUTINE_SELECT,
} from "@/lib/template-import";

async function findOwnRoutine(id: string, userId: string) {
  const routine = await db.weeklyRoutine.findFirst({
    where: { id, userId },
    select: { ...ROUTINE_SELECT, id: true, shareCode: true },
  });
  if (!routine) throw new NotFoundError("Routine not found");
  const match = routineProgram(routine);
  return {
    routine,
    program: match ? { slug: match.slug, name: match.name } : null,
  };
}

/** GET /api/routines/<id>/share — the link state, without changing it. */
export const GET = withApi(async (_request, { params }) => {
  const { id } = await params;
  const user = await getCurrentUser();
  const { routine, program } = await findOwnRoutine(id, user.id);
  return NextResponse.json({ shareCode: routine.shareCode, program });
});

/**
 * POST /api/routines/<id>/share — turns the routine's share link on (or
 * returns the existing one). `program` is set when the routine is an
 * unchanged built-in program: its link then opens that program's page.
 */
export const POST = withApi(async (_request, { params }) => {
  const { id } = await params;
  const user = await getCurrentUser();
  assertNotDemo(user);

  const { routine, program } = await findOwnRoutine(id, user.id);
  if (routine.shareCode) {
    return NextResponse.json({ shareCode: routine.shareCode, program });
  }

  // A 72-bit collision is practically impossible; retry once anyway.
  for (let attempt = 0; ; attempt++) {
    try {
      const { shareCode } = await db.weeklyRoutine.update({
        where: { id: routine.id },
        data: { shareCode: newShareCode() },
        select: { shareCode: true },
      });
      return NextResponse.json({ shareCode, program }, { status: 201 });
    } catch (error) {
      if (attempt > 0 || !isUniqueViolation(error)) throw error;
    }
  }
});

/** DELETE /api/routines/<id>/share — turns the link off. */
export const DELETE = withApi(async (_request, { params }) => {
  const { id } = await params;
  const user = await getCurrentUser();

  const { count } = await db.weeklyRoutine.updateMany({
    where: { id, userId: user.id },
    data: { shareCode: null },
  });
  if (count === 0) throw new NotFoundError("Routine not found");

  return NextResponse.json({ success: true });
});
