import { NextResponse } from "next/server";
import { auth } from "@clerk/nextjs/server";

import { withApi } from "@/lib/api-helpers";
import { getDemoConfig } from "@/lib/demo/config";
import { findDemoContext } from "@/lib/demo/session";

export const dynamic = "force-dynamic";

/**
 * GET /api/demo/session — what the demo banner and landing page need:
 *
 * - `user`    signed in with a real account (demo UI hidden)
 * - `demo`    a live demo session, with its server-side deadlines
 * - `expired` the browser presented a demo cookie that is no longer valid
 * - `none`    no identity at all
 *
 * Polled by the banner, so it does NOT count as activity — an open tab
 * can't keep an idle demo alive. Reveals nothing beyond the caller's own
 * session timing.
 */
export const GET = withApi(async () => {
  const config = getDemoConfig();
  const headers = { "Cache-Control": "no-store" };

  const { userId } = await auth();
  if (userId) {
    return NextResponse.json({ mode: "user" }, { headers });
  }

  const lookup = await findDemoContext({ touch: false });
  if (lookup.state === "active") {
    return NextResponse.json(
      {
        mode: "demo",
        expiresAt: lookup.context.expiresAt.toISOString(),
        idleExpiresAt: lookup.context.idleExpiresAt.toISOString(),
        inactivityMinutes: Math.round(config.inactivityMs / 60_000),
        serverNow: new Date().toISOString(),
      },
      { headers },
    );
  }

  return NextResponse.json(
    {
      mode: lookup.state === "rejected" ? "expired" : "none",
      demoAvailable: config.enabled,
    },
    { headers },
  );
});
