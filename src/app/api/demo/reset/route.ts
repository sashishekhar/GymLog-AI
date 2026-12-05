import { NextResponse } from "next/server";

import { DemoExpiredError, ForbiddenError, withApi } from "@/lib/api-helpers";
import { isSameOrigin } from "@/lib/demo/edge";
import { logDemo } from "@/lib/demo/log";
import { resetDemoWorkspace } from "@/lib/demo/reset";
import { findDemoContext } from "@/lib/demo/session";
import { consumeRateLimit, rateLimitedResponse } from "@/lib/rate-limit";

export const dynamic = "force-dynamic";

/**
 * POST /api/demo/reset — restore the visitor's workspace to the starter data.
 * Only ever acts on the workspace of the session in the request's own
 * cookie; it takes no ids from the client.
 */
export const POST = withApi(async (request) => {
  if (!isSameOrigin(request)) {
    throw new ForbiddenError("Cross-origin request blocked", "BAD_ORIGIN");
  }

  const lookup = await findDemoContext({ touch: true });
  if (lookup.state !== "active") throw new DemoExpiredError();
  const { sessionId } = lookup.context;

  // A reset rewrites ~200 rows; 5 per 10 minutes is plenty for a person.
  const limit = await consumeRateLimit({
    prefix: "demo:reset",
    identifier: sessionId,
    limit: 5,
    windowSeconds: 600,
  });
  if (!limit.allowed) return rateLimitedResponse(limit.retryAfterSeconds);

  try {
    await resetDemoWorkspace(sessionId);
  } catch (error) {
    logDemo("demo.reset.failed", { sessionId });
    throw error;
  }
  logDemo("demo.reset.completed", { sessionId });

  return NextResponse.json({
    ok: true,
    redirectTo: "/dashboard",
    expiresAt: lookup.context.expiresAt.toISOString(),
  });
});
