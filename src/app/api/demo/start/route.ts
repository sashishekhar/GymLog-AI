import { NextResponse } from "next/server";
import { auth } from "@clerk/nextjs/server";

import {
  AppError,
  ForbiddenError,
  NotFoundError,
  withApi,
} from "@/lib/api-helpers";
import { getDemoConfig } from "@/lib/demo/config";
import { isSameOrigin } from "@/lib/demo/edge";
import { scheduleDemoCleanup } from "@/lib/demo/cleanup";
import { logDemo } from "@/lib/demo/log";
import {
  countLiveDemoSessions,
  createDemoSession,
  findDemoContext,
  writeDemoCookie,
} from "@/lib/demo/session";
import {
  consumeRateLimit,
  ipFromRequest,
  rateLimitedResponse,
} from "@/lib/rate-limit";

export const dynamic = "force-dynamic";

const DEMO_HOME = "/dashboard";

/**
 * POST /api/demo/start — "Try live demo". Creates a private, temporary
 * workspace and sets the session cookie. The response carries only where to
 * go next and when the session ends — never the token.
 */
export const POST = withApi(async (request) => {
  const config = getDemoConfig();
  if (!config.enabled) {
    throw new NotFoundError("The live demo isn't available right now.");
  }
  if (!isSameOrigin(request)) {
    throw new ForbiddenError("Cross-origin request blocked", "BAD_ORIGIN");
  }

  // A signed-in account never gets a demo workspace (the account would win
  // anyway — see getCurrentUser — so the demo would be invisible).
  const { userId } = await auth();
  if (userId) {
    throw new AppError(
      "You're signed in — your own dashboard is waiting.",
      409,
      "SIGNED_IN",
    );
  }

  // Already in a live demo (a second tab, a double click): keep using it
  // instead of minting another workspace.
  const current = await findDemoContext({ touch: false });
  if (current.state === "active") {
    logDemo("demo.session.reused", { sessionId: current.context.sessionId });
    return NextResponse.json({
      redirectTo: DEMO_HOME,
      expiresAt: current.context.expiresAt.toISOString(),
    });
  }

  // Per-IP limit. Fails closed: in production a missing or unreachable
  // limiter refuses new demos rather than allowing unlimited ones. (Vercel
  // overwrites x-forwarded-for with the real client IP, so it can't be
  // spoofed to dodge this.) The IP lives only in the Upstash key, which
  // expires with the window.
  const limit = await consumeRateLimit({
    prefix: "demo:create",
    identifier: ipFromRequest(request),
    limit: config.createLimit,
    windowSeconds: config.createWindowSeconds,
    failClosed: true,
  });
  if (!limit.allowed) {
    logDemo("demo.create.rate_limited");
    return rateLimitedResponse(limit.retryAfterSeconds);
  }

  const now = new Date();
  // Global cap — enforced in Postgres, so it holds even without Redis. Two
  // simultaneous starts at the boundary can overshoot by one; that's fine.
  if ((await countLiveDemoSessions(now, config)) >= config.maxActiveSessions) {
    logDemo("demo.create.at_capacity", { cap: config.maxActiveSessions });
    throw new AppError(
      "The demo is busy right now. Please try again in a few minutes.",
      503,
      "DEMO_BUSY",
    );
  }

  let session;
  try {
    session = await createDemoSession({ now, config });
  } catch (error) {
    logDemo("demo.create.failed");
    throw error;
  }

  await writeDemoCookie(session.token, Math.floor(config.maxLifetimeMs / 1000));
  logDemo("demo.session.created", { sessionId: session.sessionId });
  // Vercel Hobby crons run once a day; new demo traffic keeps deletion of
  // finished sessions prompt in between (runs after the response is sent).
  scheduleDemoCleanup(10);

  return NextResponse.json(
    { redirectTo: DEMO_HOME, expiresAt: session.expiresAt.toISOString() },
    { status: 201 },
  );
});
