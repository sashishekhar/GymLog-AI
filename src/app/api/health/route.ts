import { NextResponse } from "next/server";

import { db } from "@/lib/db";

/**
 * Health check endpoint — used by uptime monitors and the backup/restore
 * runbook to verify the app and database are reachable.
 *
 * Public (no auth): returns 200 with `{ status: "ok" }` when the database
 * responds to a trivial query, or 503 with `{ status: "degraded" }` when the
 * database is unreachable. Never throws — a monitor should see a 503, not a
 * 500 stack trace.
 */
export const dynamic = "force-dynamic";

export async function GET() {
  try {
    // Trivial query — verifies the pooled connection is alive without
    // loading any user data.
    await db.$queryRaw`SELECT 1`;
    return NextResponse.json({ status: "ok" });
  } catch (error) {
    console.error("[HEALTH]", error);
    return NextResponse.json(
      { status: "degraded", error: "Database unreachable" },
      { status: 503 },
    );
  }
}
