import { NextResponse } from "next/server";

import { getCurrentUser } from "@/lib/auth";
import { withApi, NotFoundError } from "@/lib/api-helpers";
import { findProgram } from "@/lib/programs";
import { withRateLimit } from "@/lib/rate-limit";
import { importProgramSchema } from "@/lib/schemas";
import { importProgram } from "@/lib/template-import";

/**
 * POST /api/programs/<slug>/import  { setAsRoutine?: boolean }
 * Copies a ready-made program into the user's templates and, optionally,
 * makes it their active weekly routine.
 */
export const POST = withApi(async (request, { params }) => {
  const limited = await withRateLimit(request, {
    prefix: "templates:import",
    limit: 10,
  });
  if (limited) return limited;

  const { slug } = await params;
  const program = findProgram(slug);
  if (!program) throw new NotFoundError("Program not found");

  // The body is optional: no body means "just the workouts".
  const payload: unknown = await request.json().catch(() => ({}));
  const parsed = importProgramSchema.safeParse(payload);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.flatten().fieldErrors },
      { status: 400 },
    );
  }

  const user = await getCurrentUser();
  const result = await importProgram(user.id, program, parsed.data);
  return NextResponse.json(result, { status: 201 });
});
