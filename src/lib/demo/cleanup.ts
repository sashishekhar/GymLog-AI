import { after } from "next/server";

import { db } from "@/lib/db";
import type { Prisma } from "@/generated/prisma/client";
import { getDemoConfig, type DemoConfig } from "@/lib/demo/config";
import { deleteDemoPrincipal } from "@/lib/demo/principal";
import { logDemo } from "@/lib/demo/log";

/**
 * Deletes the workspaces of finished demo sessions.
 *
 * Expiry itself is enforced on every request (session.ts), so this job only
 * removes data from sessions that can no longer be used — a late or failed
 * run delays deletion, never restores access.
 *
 * Safe to run concurrently and to retry:
 * 1. Mark ACTIVE sessions past their lifetime/idle limit as EXPIRED.
 * 2. Claim a bounded batch of EXPIRED/REVOKED, not-yet-cleaned sessions with
 *    a time-limited lease (`FOR UPDATE SKIP LOCKED`): two workers never
 *    claim the same session, and a crashed worker's lease just lapses.
 * 3. For each claimed session, in one transaction: delete the workspace
 *    (guarded — only ever a demo user) and mark the session cleaned.
 *    Failures are recorded on the row and retried by a later run.
 * 4. Prune cleaned tombstones after a week; sweep orphaned demo users.
 *
 * It takes no ids from any caller: what to delete is decided here, from the
 * database alone.
 */

export interface CleanupReport {
  expiredMarked: number;
  claimed: number;
  deleted: number;
  failed: number;
  tombstonesPruned: number;
  orphansDeleted: number;
  /** Finished sessions still waiting for deletion after this run. */
  pending: number;
  /** Sessions that have failed MAX_ATTEMPTS times and need a human. */
  stuck: number;
}

export const DEFAULT_BATCH_SIZE = 25;
/** How long a claim lasts before another run may retry the session. */
const LEASE_MS = 5 * 60_000;
/** After this many failed attempts a session stops being retried and is
 *  reported as stuck (logged as an error on every run). */
const MAX_ATTEMPTS = 8;
const TOMBSTONE_TTL_MS = 7 * 86_400_000;
const TX_OPTIONS = { maxWait: 10_000, timeout: 20_000 };

type DeleteWorkspace = (
  tx: Prisma.TransactionClient,
  userId: string,
) => Promise<boolean>;

/** Postgres timestamp(3) columns hold UTC; pin the parameter to UTC so the
 *  comparison never depends on the connection's TimeZone setting. */
const utc = (date: Date) => date.toISOString();

export async function runDemoCleanup(
  options: {
    batchSize?: number;
    now?: Date;
    config?: DemoConfig;
    /** Test seam: replaces the workspace deletion (to simulate failures). */
    deleteWorkspace?: DeleteWorkspace;
  } = {},
): Promise<CleanupReport> {
  const now = options.now ?? new Date();
  const config = options.config ?? getDemoConfig();
  const batchSize = options.batchSize ?? DEFAULT_BATCH_SIZE;
  const deleteWorkspace = options.deleteWorkspace ?? deleteDemoPrincipal;

  // 1. Expire sessions nobody has been turned away from yet.
  const { count: expiredMarked } = await db.demoSession.updateMany({
    where: {
      status: "ACTIVE",
      OR: [
        { expiresAt: { lte: now } },
        {
          lastActiveAt: { lte: new Date(now.getTime() - config.inactivityMs) },
        },
      ],
    },
    data: { status: "EXPIRED" },
  });

  // 2. Claim a batch.
  const leaseUntil = new Date(now.getTime() + LEASE_MS);
  const claimed = await db.$queryRaw<
    Array<{ id: string; userId: string | null; cleanupAttempts: number }>
  >`
    UPDATE "DemoSession"
       SET "cleanupAt" = (${utc(leaseUntil)}::timestamptz AT TIME ZONE 'UTC'),
           "cleanupAttempts" = "cleanupAttempts" + 1
     WHERE id IN (
       SELECT id FROM "DemoSession"
        WHERE status IN ('EXPIRED', 'REVOKED')
          AND "cleanedAt" IS NULL
          AND "cleanupAttempts" < ${MAX_ATTEMPTS}
          AND ("cleanupAt" IS NULL
               OR "cleanupAt" < (${utc(now)}::timestamptz AT TIME ZONE 'UTC'))
        ORDER BY "cleanupAt" ASC NULLS FIRST, "expiresAt" ASC
        LIMIT ${batchSize}
        FOR UPDATE SKIP LOCKED
     )
    RETURNING id, "userId", "cleanupAttempts"`;

  // 3. Delete each claimed workspace.
  let deleted = 0;
  let failed = 0;
  for (const session of claimed) {
    try {
      await db.$transaction(async (tx) => {
        if (session.userId) {
          const removed = await deleteWorkspace(tx, session.userId);
          if (!removed) {
            // Already gone, or (never expected) not a demo user — in which
            // case it was NOT deleted; just unlink it.
            const stillThere = await tx.user.count({
              where: { id: session.userId },
            });
            if (stillThere) {
              logDemo("demo.anomaly", {
                kind: "cleanup_target_not_demo",
                sessionId: session.id,
              });
            }
          }
        }
        await tx.demoSession.update({
          where: { id: session.id },
          data: {
            userId: null,
            cleanedAt: now,
            cleanupAt: null,
            lastCleanupError: null,
          },
        });
      }, TX_OPTIONS);
      deleted++;
    } catch (error) {
      failed++;
      const code = errorCode(error);
      await db.demoSession
        .updateMany({
          where: { id: session.id },
          data: { lastCleanupError: code },
        })
        .catch(() => {});
      logDemo("demo.cleanup.failed", {
        sessionId: session.id,
        attempt: session.cleanupAttempts,
        error: code,
      });
      reportToSentry(error);
    }
  }

  // 4a. Tombstones have done their job (idempotent retries) after a week.
  const { count: tombstonesPruned } = await db.demoSession.deleteMany({
    where: { cleanedAt: { lt: new Date(now.getTime() - TOMBSTONE_TTL_MS) } },
  });

  // 4b. Demo users with no session can't be reached by anyone. Nothing
  // should create them (sessions and workspaces are created together), so
  // this is a safety net; wait a full lifetime so an in-flight creation or
  // reset is never touched.
  const orphans = await db.user.findMany({
    where: {
      isDemo: true,
      demoSession: null,
      createdAt: { lt: new Date(now.getTime() - config.maxLifetimeMs) },
    },
    select: { id: true },
    take: batchSize,
  });
  let orphansDeleted = 0;
  for (const orphan of orphans) {
    try {
      const removed = await db.$transaction(
        (tx) => deleteWorkspace(tx, orphan.id),
        TX_OPTIONS,
      );
      if (removed) orphansDeleted++;
    } catch (error) {
      logDemo("demo.cleanup.failed", {
        kind: "orphan",
        error: errorCode(error),
      });
    }
  }

  const finished = {
    status: { in: ["EXPIRED" as const, "REVOKED" as const] },
    cleanedAt: null,
  };
  const [pending, stuck] = await Promise.all([
    db.demoSession.count({ where: finished }),
    db.demoSession.count({
      where: { ...finished, cleanupAttempts: { gte: MAX_ATTEMPTS } },
    }),
  ]);
  if (stuck > 0) logDemo("demo.cleanup.stuck", { stuck });

  const report: CleanupReport = {
    expiredMarked,
    claimed: claimed.length,
    deleted,
    failed,
    tombstonesPruned,
    orphansDeleted,
    pending,
    stuck,
  };
  logDemo("demo.cleanup.completed", { ...report });
  return report;
}

/**
 * Runs a small cleanup batch after the current response is sent (Next.js
 * `after`). Vercel Hobby crons fire only once a day, so piggybacking on demo
 * traffic is what keeps deletion prompt: finished sessions are typically
 * deleted when the next visitor starts or ends a demo. Never delays or fails
 * the request it rides on.
 */
export function scheduleDemoCleanup(batchSize = 5): void {
  try {
    after(async () => {
      try {
        await runDemoCleanup({ batchSize });
      } catch (error) {
        logDemo("demo.cleanup.failed", {
          kind: "background",
          error: errorCode(error),
        });
        reportToSentry(error);
      }
    });
  } catch {
    // Outside a request scope (scripts, tests): nothing to piggyback on.
  }
}

/** A short, content-free description of an error: a Prisma/pg code or the
 *  error class — never a message that could echo data. */
function errorCode(error: unknown): string {
  const code = (error as { code?: unknown } | null)?.code;
  if (typeof code === "string") return code.slice(0, 40);
  return error instanceof Error ? error.name.slice(0, 40) : "UNKNOWN";
}

function reportToSentry(error: unknown): void {
  if (!process.env.SENTRY_DSN) return;
  import("@sentry/nextjs")
    .then((Sentry) => Sentry.captureException(error))
    .catch(() => {});
}
