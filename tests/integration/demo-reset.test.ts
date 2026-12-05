import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";

/** "Reset demo": restores the starter data, only for the caller, without
 *  extending the session, and stays consistent under concurrency. */

const clerk = vi.hoisted(() => ({ userId: null as string | null }));
vi.mock("@clerk/nextjs/server", () => ({
  auth: vi.fn(async () => ({ userId: clerk.userId })),
  clerkClient: vi.fn(),
}));
const browser = vi.hoisted(() => ({ jar: new Map<string, string>() }));
vi.mock("next/headers", () => ({
  cookies: vi.fn(async () => ({
    get: (name: string) =>
      browser.jar.has(name)
        ? { name, value: browser.jar.get(name)! }
        : undefined,
    set: (name: string, value: string, options?: { maxAge?: number }) => {
      if (options?.maxAge === 0) browser.jar.delete(name);
      else browser.jar.set(name, value);
    },
  })),
}));
vi.mock("@/lib/db", async () => {
  if (!process.env.TEST_DATABASE_URL) return { db: {} };
  return await vi.importActual("@/lib/db");
});

import { db } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";
import { createDemoSession } from "@/lib/demo/session";
import { resetDemoWorkspace } from "@/lib/demo/reset";
import { DEMO_SEED_COUNTS } from "@/lib/demo/seed";
import { POST as resetRoute } from "@/app/api/demo/reset/route";
import { POST as logWeight } from "@/app/api/weight/route";
import { cleanupDemoSessions, demoRequest, NO_PARAMS } from "../demo-helpers";

const DB_TIMEOUT = 120_000;
const COOKIE = "gymlog-demo";
const tokens: string[] = [];

async function newSession() {
  const created = await createDemoSession();
  tokens.push(created.token);
  return created;
}

async function workspaceCounts(userId: string) {
  const [
    workoutTemplates,
    templateExercises,
    workoutSessions,
    workoutSets,
    weeklyRoutines,
    weightLogs,
    bodyMeasurements,
    meals,
    exerciseNotes,
  ] = await Promise.all([
    db.workoutTemplate.count({ where: { userId } }),
    db.templateExercise.count({ where: { workoutTemplate: { userId } } }),
    db.workoutSession.count({ where: { userId } }),
    db.workoutSet.count({
      where: { workoutExercise: { workoutSession: { userId } } },
    }),
    db.weeklyRoutine.count({ where: { userId } }),
    db.weightLog.count({ where: { userId } }),
    db.bodyMeasurement.count({ where: { userId } }),
    db.meal.count({ where: { userId } }),
    db.exerciseNote.count({ where: { userId } }),
  ]);
  return {
    workoutTemplates,
    templateExercises,
    workoutSessions,
    workoutSets,
    weeklyRoutines,
    weightLogs,
    bodyMeasurements,
    meals,
    exerciseNotes,
  };
}

const sessionRow = (id: string) =>
  db.demoSession.findUniqueOrThrow({ where: { id } });

describe.skipIf(!process.env.TEST_DATABASE_URL)("demo reset", () => {
  beforeEach(() => {
    vi.stubEnv("DEMO_ENABLED", "true");
    clerk.userId = null;
    browser.jar.clear();
    vi.spyOn(console, "info").mockImplementation(() => {});
  });

  afterAll(async () => {
    vi.unstubAllEnvs();
    await cleanupDemoSessions({ tokens });
  }, DB_TIMEOUT);

  it(
    "seeds exactly the documented starter data",
    async () => {
      const { userId } = await newSession();
      expect(await workspaceCounts(userId)).toEqual(DEMO_SEED_COUNTS);
    },
    DB_TIMEOUT,
  );

  it(
    "restores the starter data, removes the visitor's changes, and keeps the session",
    async () => {
      const { token, sessionId, userId, expiresAt } = await newSession();
      // The visitor makes changes: adds a weigh-in, deletes a workout.
      await db.weightLog.create({ data: { userId, weightKg: 99 } });
      const doomed = await db.workoutSession.findFirstOrThrow({
        where: { userId },
      });
      await db.workoutSession.delete({ where: { id: doomed.id } });

      browser.jar.set(COOKIE, token);
      const res = await resetRoute(
        demoRequest("/api/demo/reset", { method: "POST" }),
        NO_PARAMS,
      );
      expect(res.status).toBe(200);

      const row = await sessionRow(sessionId);
      expect(row.userId).not.toBe(userId);
      expect(row.expiresAt.getTime()).toBe(expiresAt.getTime());
      expect(row.status).toBe("ACTIVE");
      expect(await workspaceCounts(row.userId!)).toEqual(DEMO_SEED_COUNTS);
      // The old workspace, and the visitor's changes with it, are gone.
      expect(await db.user.count({ where: { id: userId } })).toBe(0);
      expect(await db.weightLog.count({ where: { userId } })).toBe(0);
      // Same cookie, new workspace.
      expect((await getCurrentUser()).id).toBe(row.userId);
    },
    DB_TIMEOUT,
  );

  it(
    "does not touch another visitor's workspace",
    async () => {
      const mine = await newSession();
      const theirs = await newSession();
      await db.weightLog.create({
        data: { userId: theirs.userId, weightKg: 81 },
      });
      const before = await workspaceCounts(theirs.userId);

      await resetDemoWorkspace(mine.sessionId);

      expect(await workspaceCounts(theirs.userId)).toEqual(before);
      expect((await sessionRow(theirs.sessionId)).userId).toBe(theirs.userId);
    },
    DB_TIMEOUT,
  );

  it(
    "rejects a cross-origin request and an ended session",
    async () => {
      const { token, sessionId } = await newSession();
      browser.jar.set(COOKIE, token);
      const crossOrigin = await resetRoute(
        demoRequest("/api/demo/reset", {
          method: "POST",
          origin: "https://evil.example",
        }),
        NO_PARAMS,
      );
      expect(crossOrigin.status).toBe(403);

      await db.demoSession.update({
        where: { id: sessionId },
        data: { status: "REVOKED", revokedAt: new Date() },
      });
      const ended = await resetRoute(
        demoRequest("/api/demo/reset", { method: "POST" }),
        NO_PARAMS,
      );
      expect(ended.status).toBe(401);
      expect((await ended.json()).code).toBe("DEMO_EXPIRED");
    },
    DB_TIMEOUT,
  );

  it(
    "stays consistent when two resets race",
    async () => {
      const { sessionId, userId } = await newSession();
      const results = await Promise.allSettled([
        resetDemoWorkspace(sessionId),
        resetDemoWorkspace(sessionId),
      ]);
      expect(results.every((r) => r.status === "fulfilled")).toBe(true);
      const created = results.map(
        (r) => (r as PromiseFulfilledResult<string>).value,
      );

      const row = await sessionRow(sessionId);
      // Exactly one workspace survives: the later reset's.
      expect(created).toContain(row.userId);
      const survivors = await db.user.count({
        where: { id: { in: [userId, ...created] } },
      });
      expect(survivors).toBe(1);
      expect(await workspaceCounts(row.userId!)).toEqual(DEMO_SEED_COUNTS);
    },
    DB_TIMEOUT,
  );

  it(
    "a write racing a reset can only land in the visitor's own old or new workspace",
    async () => {
      const { token, sessionId } = await newSession();
      browser.jar.set(COOKIE, token);
      const [write, reset] = await Promise.allSettled([
        logWeight(
          demoRequest("/api/weight", {
            method: "POST",
            body: { weightKg: 72, loggedAt: new Date().toISOString() },
          }),
          NO_PARAMS,
        ),
        resetDemoWorkspace(sessionId),
      ]);
      expect(reset.status).toBe("fulfilled");
      // The write either succeeded or failed cleanly — never a 500.
      if (write.status === "fulfilled") {
        expect([201, 404, 409]).toContain(write.value.status);
      }

      const row = await sessionRow(sessionId);
      const counts = await workspaceCounts(row.userId!);
      // Seed data intact; at most the one racing weigh-in on top of it.
      expect(counts.workoutSessions).toBe(DEMO_SEED_COUNTS.workoutSessions);
      expect(
        counts.weightLogs - DEMO_SEED_COUNTS.weightLogs,
      ).toBeGreaterThanOrEqual(0);
      expect(
        counts.weightLogs - DEMO_SEED_COUNTS.weightLogs,
      ).toBeLessThanOrEqual(1);
    },
    DB_TIMEOUT,
  );
});
