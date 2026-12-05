import {
  afterAll,
  afterEach,
  beforeAll,
  describe,
  expect,
  it,
  vi,
} from "vitest";

/**
 * Cleanup of finished demo sessions: what is deleted, what must survive,
 * retries, idempotency, concurrent workers, and the cron endpoint's auth.
 *
 * Other test files share this database, so assertions are about the
 * sessions this file creates, never global totals.
 */

vi.mock("@/lib/db", async () => {
  if (!process.env.TEST_DATABASE_URL) return { db: {} };
  return await vi.importActual("@/lib/db");
});

import { db } from "@/lib/db";
import { runDemoCleanup } from "@/lib/demo/cleanup";
import { createDemoSession, resolveDemoToken } from "@/lib/demo/session";
import { GET as cleanupRoute } from "@/app/api/demo/cleanup/route";
import { cleanupTestUser, createTestUser, type TestUser } from "../helpers";
import { cleanupDemoSessions } from "../demo-helpers";

const DB_TIMEOUT = 120_000;
const MIN = 60_000;
const tokens: string[] = [];

async function newSession(now = new Date()) {
  const created = await createDemoSession({ now });
  tokens.push(created.token);
  return created;
}

/** Every row a workspace can own, counted for a user id. */
async function rowsOwnedBy(userId: string) {
  const counts = await Promise.all([
    db.user.count({ where: { id: userId } }),
    db.workoutSession.count({ where: { userId } }),
    db.workoutExercise.count({ where: { workoutSession: { userId } } }),
    db.workoutSet.count({
      where: { workoutExercise: { workoutSession: { userId } } },
    }),
    db.workoutTemplate.count({ where: { userId } }),
    db.templateExercise.count({ where: { workoutTemplate: { userId } } }),
    db.weeklyRoutine.count({ where: { userId } }),
    db.routineDay.count({ where: { routine: { userId } } }),
    db.exercise.count({ where: { userId } }),
    db.exerciseNote.count({ where: { userId } }),
    db.meal.count({ where: { userId } }),
    db.mealItem.count({ where: { meal: { userId } } }),
    db.food.count({ where: { userId } }),
    db.food.count({
      where: { sourceKey: { startsWith: `estimate:${userId}:` } },
    }),
    db.savedMeal.count({ where: { userId } }),
    db.weightLog.count({ where: { userId } }),
    db.bodyMeasurement.count({ where: { userId } }),
    db.nutritionProfile.count({ where: { userId } }),
    db.injury.count({ where: { userId } }),
    db.deload.count({ where: { userId } }),
    db.excludedExercise.count({ where: { userId } }),
  ]);
  return counts.reduce((sum, n) => sum + n, 0);
}

/** Gives a workspace one of everything the seed doesn't create, including a
 *  custom exercise used in a template AND a workout (the RESTRICT case) and
 *  an ownerless meal-parser estimate food. */
async function addEverything(userId: string) {
  const custom = await db.exercise.create({
    data: { userId, name: `Custom ${userId}`, primaryMuscleGroup: "Back" },
  });
  await db.workoutTemplate.create({
    data: {
      userId,
      name: "Custom template",
      templateExercises: { create: { exerciseId: custom.id, order: 1 } },
    },
  });
  await db.workoutSession.create({
    data: {
      userId,
      name: "Custom workout",
      workoutExercises: {
        create: {
          exerciseId: custom.id,
          order: 1,
          sets: { create: { order: 1, reps: 5, weightKg: 50 } },
        },
      },
    },
  });
  const estimate = await db.food.create({
    data: {
      userId: null,
      name: "Grandma's curry (estimate)",
      servingSize: 100,
      servingUnit: "g",
      calories: 150,
      proteinGrams: 8,
      carbGrams: 10,
      fatGrams: 8,
      source: "ESTIMATE",
      sourceKey: `estimate:${userId}:abc123`,
    },
  });
  await db.meal.create({
    data: {
      userId,
      type: "DINNER",
      eatenAt: new Date(),
      items: { create: { foodId: estimate.id, quantity: 2, grams: 200 } },
    },
  });
  await db.food.create({
    data: {
      userId,
      name: "My shake",
      servingSize: 1,
      servingUnit: "scoop",
      calories: 120,
      proteinGrams: 24,
      carbGrams: 3,
      fatGrams: 1,
    },
  });
  await db.savedMeal.create({
    data: { userId, name: "Usual", description: "shake", items: [] },
  });
  await db.injury.create({ data: { userId, region: "KNEE" } });
  await db.deload.create({
    data: { userId, startDate: "2026-01-01", endDate: "2026-01-07" },
  });
  await db.excludedExercise.create({ data: { userId, name: "Deadlift" } });
}

describe.skipIf(!process.env.TEST_DATABASE_URL)("demo cleanup", () => {
  let realUser: TestUser;
  let publicExercises: number;
  let curatedFoods: number;

  beforeAll(async () => {
    vi.spyOn(console, "info").mockImplementation(() => {});
    vi.spyOn(console, "error").mockImplementation(() => {});
    realUser = await createTestUser();
    await db.weightLog.create({ data: { userId: realUser.id, weightKg: 80 } });
    await db.workoutSession.create({
      data: { userId: realUser.id, name: "Real workout", status: "COMPLETED" },
    });
    publicExercises = await db.exercise.count({ where: { isPublic: true } });
    // Make sure the curated foods exist before counting them.
    await newSession();
    curatedFoods = await db.food.count({ where: { source: "CURATED" } });
  }, DB_TIMEOUT);

  afterEach(() => vi.unstubAllEnvs());

  afterAll(async () => {
    await cleanupDemoSessions({ tokens });
    await cleanupTestUser(realUser.id);
  }, DB_TIMEOUT);

  it(
    "deletes expired, inactive and ended workspaces completely, and nothing else",
    async () => {
      const now = new Date();
      const expired = await newSession(new Date(now.getTime() - 61 * MIN));
      const inactive = await newSession(new Date(now.getTime() - 21 * MIN));
      const ended = await newSession();
      await db.demoSession.update({
        where: { id: ended.sessionId },
        data: { status: "REVOKED", revokedAt: now },
      });
      const live = await newSession();
      for (const s of [expired, inactive, ended]) await addEverything(s.userId);
      const liveRowsBefore = await rowsOwnedBy(live.userId);
      const realRowsBefore = await rowsOwnedBy(realUser.id);

      const report = await runDemoCleanup({ now, batchSize: 100 });
      expect(report.failed).toBe(0);

      for (const s of [expired, inactive, ended]) {
        expect(await rowsOwnedBy(s.userId)).toBe(0);
        const row = await db.demoSession.findUniqueOrThrow({
          where: { id: s.sessionId },
        });
        expect(row.cleanedAt).not.toBeNull();
        expect(row.userId).toBeNull();
        expect(row.status).not.toBe("ACTIVE");
        expect((await resolveDemoToken(s.token)).ok).toBe(false);
      }

      // Untouched: the live demo, the real account, shared reference data.
      expect(await rowsOwnedBy(live.userId)).toBe(liveRowsBefore);
      expect((await resolveDemoToken(live.token)).ok).toBe(true);
      expect(await rowsOwnedBy(realUser.id)).toBe(realRowsBefore);
      expect(await db.exercise.count({ where: { isPublic: true } })).toBe(
        publicExercises,
      );
      expect(await db.food.count({ where: { source: "CURATED" } })).toBe(
        curatedFoods,
      );
    },
    DB_TIMEOUT,
  );

  it(
    "is idempotent: a second run finds nothing more to do for those sessions",
    async () => {
      const s = await newSession(new Date(Date.now() - 61 * MIN));
      await runDemoCleanup({ batchSize: 100 });
      const first = await db.demoSession.findUniqueOrThrow({
        where: { id: s.sessionId },
      });

      await runDemoCleanup({ batchSize: 100 });
      const second = await db.demoSession.findUniqueOrThrow({
        where: { id: s.sessionId },
      });
      expect(second.cleanedAt?.getTime()).toBe(first.cleanedAt?.getTime());
      expect(second.cleanupAttempts).toBe(first.cleanupAttempts);
    },
    DB_TIMEOUT,
  );

  it(
    "retries a failed deletion on a later run, and denies access meanwhile",
    async () => {
      const now = new Date();
      const s = await newSession(new Date(now.getTime() - 61 * MIN));

      const failing = await runDemoCleanup({
        now,
        batchSize: 100,
        deleteWorkspace: async () => {
          throw Object.assign(new Error("simulated outage"), { code: "P1001" });
        },
      });
      expect(failing.failed).toBeGreaterThanOrEqual(1);
      let row = await db.demoSession.findUniqueOrThrow({
        where: { id: s.sessionId },
      });
      expect(row.cleanedAt).toBeNull();
      expect(row.lastCleanupError).toBe("P1001");
      expect(await db.user.count({ where: { id: s.userId } })).toBe(1);
      // Data not yet deleted — but the session is still refused.
      expect((await resolveDemoToken(s.token)).ok).toBe(false);

      // Inside the lease, the session isn't retried yet...
      await runDemoCleanup({
        now: new Date(now.getTime() + MIN),
        batchSize: 100,
      });
      row = await db.demoSession.findUniqueOrThrow({
        where: { id: s.sessionId },
      });
      expect(row.cleanedAt).toBeNull();

      // ...after it lapses, the next run finishes the job.
      await runDemoCleanup({
        now: new Date(now.getTime() + 6 * MIN),
        batchSize: 100,
      });
      row = await db.demoSession.findUniqueOrThrow({
        where: { id: s.sessionId },
      });
      expect(row.cleanedAt).not.toBeNull();
      expect(row.lastCleanupError).toBeNull();
      expect(await rowsOwnedBy(s.userId)).toBe(0);
    },
    DB_TIMEOUT,
  );

  it(
    "lets concurrent workers share the work without double-processing",
    async () => {
      const old = new Date(Date.now() - 61 * MIN);
      const sessions = [
        await newSession(old),
        await newSession(old),
        await newSession(old),
      ];
      const reports = await Promise.all([
        runDemoCleanup({ batchSize: 100 }),
        runDemoCleanup({ batchSize: 100 }),
      ]);
      expect(reports.every((r) => r.failed === 0)).toBe(true);
      for (const s of sessions) {
        const row = await db.demoSession.findUniqueOrThrow({
          where: { id: s.sessionId },
        });
        expect(row.cleanedAt).not.toBeNull();
        expect(row.cleanupAttempts).toBe(1); // claimed by exactly one worker
        expect(await rowsOwnedBy(s.userId)).toBe(0);
      }
    },
    DB_TIMEOUT,
  );

  it(
    "never deletes a real account, even if a session points at one",
    async () => {
      const victim = await createTestUser();
      await db.weightLog.create({ data: { userId: victim.id, weightKg: 70 } });
      const session = await db.demoSession.create({
        data: {
          tokenHash: `test-${victim.id}`,
          userId: victim.id,
          status: "EXPIRED",
          expiresAt: new Date(Date.now() - MIN),
        },
      });
      try {
        await runDemoCleanup({ batchSize: 100 });
        expect(await rowsOwnedBy(victim.id)).toBe(2); // user + weigh-in
        const row = await db.demoSession.findUniqueOrThrow({
          where: { id: session.id },
        });
        expect(row.userId).toBeNull(); // unlinked, not deleted
      } finally {
        await db.demoSession.deleteMany({ where: { id: session.id } });
        await cleanupTestUser(victim.id);
      }
    },
    DB_TIMEOUT,
  );

  describe("GET /api/demo/cleanup", () => {
    const SECRET = "test-cron-secret-0123456789abcdef";
    const call = (authorization?: string) =>
      cleanupRoute(
        new Request("http://localhost/api/demo/cleanup", {
          headers: authorization ? { authorization } : {},
        }),
      );

    it("refuses to run when CRON_SECRET is not configured", async () => {
      vi.stubEnv("CRON_SECRET", "");
      expect((await call(`Bearer ${SECRET}`)).status).toBe(503);
    });

    it("rejects a missing or wrong secret", async () => {
      vi.stubEnv("CRON_SECRET", SECRET);
      expect((await call()).status).toBe(401);
      expect((await call("Bearer wrong")).status).toBe(401);
      expect((await call(SECRET)).status).toBe(401); // missing "Bearer "
    });

    it(
      "runs with the right secret and returns counts only",
      async () => {
        vi.stubEnv("CRON_SECRET", SECRET);
        const res = await call(`Bearer ${SECRET}`);
        expect(res.status).toBe(200);
        const body = await res.json();
        expect(Object.keys(body).sort()).toEqual(
          [
            "claimed",
            "deleted",
            "expiredMarked",
            "failed",
            "orphansDeleted",
            "pending",
            "stuck",
            "tombstonesPruned",
          ].sort(),
        );
      },
      DB_TIMEOUT,
    );
  });
});
