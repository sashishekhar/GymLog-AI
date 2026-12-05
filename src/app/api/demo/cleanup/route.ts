import { createHash, timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";

import { runDemoCleanup } from "@/lib/demo/cleanup";

export const dynamic = "force-dynamic";
// A full batch is a few hundred quick statements; leave headroom.
export const maxDuration = 60;

/**
 * GET /api/demo/cleanup — the scheduled demo cleanup (vercel.json cron).
 *
 * Vercel Cron calls it with `Authorization: Bearer $CRON_SECRET`. Anything
 * else is rejected, and with no CRON_SECRET configured it refuses to run at
 * all — fail closed. It accepts no parameters: what to delete is decided by
 * the database (finished sessions only), never by the caller.
 */
export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || secret.length < 16) {
    return NextResponse.json(
      { error: "Cleanup is not configured", code: "NOT_CONFIGURED" },
      { status: 503 },
    );
  }
  if (!matches(request.headers.get("authorization"), `Bearer ${secret}`)) {
    return NextResponse.json(
      { error: "Unauthorized", code: "UNAUTHENTICATED" },
      { status: 401 },
    );
  }

  try {
    const report = await runDemoCleanup({ batchSize: 100 });
    return NextResponse.json(report, {
      headers: { "Cache-Control": "no-store" },
    });
  } catch (error) {
    // Details are in the structured log / Sentry; the caller gets no internals.
    console.error("[DEMO_CLEANUP]", (error as Error)?.name ?? "error");
    return NextResponse.json({ error: "Cleanup failed" }, { status: 500 });
  }
}

/** Constant-time comparison. Hashing first gives equal-length inputs, so the
 *  comparison leaks neither content nor length. */
function matches(presented: string | null, expected: string): boolean {
  if (!presented) return false;
  const a = createHash("sha256").update(presented).digest();
  const b = createHash("sha256").update(expected).digest();
  return timingSafeEqual(a, b);
}
