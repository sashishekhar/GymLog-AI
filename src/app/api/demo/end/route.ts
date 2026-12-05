import { NextResponse } from "next/server";

import { ForbiddenError, withApi } from "@/lib/api-helpers";
import { isSameOrigin } from "@/lib/demo/edge";
import { scheduleDemoCleanup } from "@/lib/demo/cleanup";
import { logDemo } from "@/lib/demo/log";
import {
  findDemoContext,
  revokeDemoSession,
  writeDemoCookie,
} from "@/lib/demo/session";

export const dynamic = "force-dynamic";

/**
 * POST /api/demo/end — "End demo". Revokes the session immediately (every
 * later request with this cookie is denied) and clears the cookie. The
 * workspace data is deleted by the cleanup job. Idempotent: ending an
 * already-dead or missing session still succeeds.
 */
export const POST = withApi(async (request) => {
  if (!isSameOrigin(request)) {
    throw new ForbiddenError("Cross-origin request blocked", "BAD_ORIGIN");
  }

  const lookup = await findDemoContext({ touch: false });
  if (lookup.state === "active") {
    await revokeDemoSession(lookup.context.sessionId);
    logDemo("demo.session.ended", { sessionId: lookup.context.sessionId });
    // Delete this (now revoked) workspace right after the response.
    scheduleDemoCleanup(5);
  }

  await writeDemoCookie(null);
  return NextResponse.json({ redirectTo: "/" });
});
