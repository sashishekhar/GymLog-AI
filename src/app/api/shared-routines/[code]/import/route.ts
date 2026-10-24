import { NextResponse } from "next/server";

import { getCurrentUser } from "@/lib/auth";
import { withApi, NotFoundError } from "@/lib/api-helpers";
import { withRateLimit } from "@/lib/rate-limit";
import { importProgramSchema, shareCodeSchema } from "@/lib/schemas";
import { importSharedRoutine, LINK_GONE } from "@/lib/template-import";

/**
 * POST /api/shared-routines/<code>/import  { setAsRoutine?: boolean }
 * Adds a copy of the week and its workouts; optionally makes it active.
 */
export const POST = withApi(async (request, { params }) => {
  const limited = await withRateLimit(request, {
    prefix: "templates:import",
    limit: 10,
  });
  if (limited) return limited;

  const { code } = await params;
  if (!shareCodeSchema.safeParse(code).success) {
    throw new NotFoundError(LINK_GONE);
  }

  const payload: unknown = await request.json().catch(() => ({}));
  const parsed = importProgramSchema.safeParse(payload);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.flatten().fieldErrors },
      { status: 400 },
    );
  }

  const user = await getCurrentUser();
  const result = await importSharedRoutine(user.id, code, parsed.data);
  return NextResponse.json(result, { status: 201 });
});
