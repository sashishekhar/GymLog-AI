import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

/**
 * Account deletion and data export against the real database: deleting an
 * account removes every row it owns (including the ON DELETE RESTRICT case:
 * a custom exercise used in a template and a workout) and nothing of anyone
 * else's; the CSV export reads only the caller's rows.
 *
 * Other test files share this database, so assertions are about the users
 * this file creates, never global totals.
 */

vi.mock("@/lib/auth", () => ({ getCurrentUser: vi.fn() }));
vi.mock("@/lib/db", async () => {
  if (!process.env.TEST_DATABASE_URL) return { db: {} };
  return await vi.importActual("@/lib/db");
});

import { db } from "@/lib/db";
import { deleteAccountData, DELETE_TX_OPTIONS } from "@/lib/account";
import { buildExport } from "@/lib/account-export";
import { cleanupTestUser, createTestUser, type TestUser } from "../helpers";

const DB_TIMEOUT = 120_000;

/** Every row an account can own, counted for a user id. */
async function rowsOwnedBy(userId: string) {
  const counts = await Promise.all([
    db.user.count({ where: { id: userId } }),
    db.workoutSession.count({ where: { userId } }),
    db.workoutSet.count({
      where: { workoutExercise: { workoutSession: { userId } } },
    }),
    db.workoutTemplate.count({ where: { userId } }),
    db.weeklyRoutine.count({ where: { userId } }),
    db.exercise.count({ where: { userId } }),
    db.exerciseNote.count({ where: { userId } }),
    db.meal.count({ where: { userId } }),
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

/** One of everything, with names unique to the user. */
async function addEverything(userId: string, tag: string) {
  const custom = await db.exercise.create({
    data: { userId, name: `Custom ${tag}`, primaryMuscleGroup: "Back" },
  });
  const template = await db.workoutTemplate.create({
    data: {
      userId,
      name: `Template ${tag}`,
      templateExercises: { create: { exerciseId: custom.id, order: 1 } },
    },
  });
  await db.weeklyRoutine.create({
    data: {
      userId,
      name: `Routine ${tag}`,
      days: { create: { dayOfWeek: "MONDAY", templateId: template.id } },
    },
  });
  await db.workoutSession.create({
    data: {
      userId,
      name: `Workout ${tag}`,
      templateId: template.id,
      workoutExercises: {
        create: {
          exerciseId: custom.id,
          order: 1,
          sets: { create: { order: 1, reps: 5, weightKg: 50, notes: tag } },
        },
      },
    },
  });
  await db.exerciseNote.create({
    data: { userId, exerciseId: custom.id, cue: `Brace ${tag}` },
  });
  const estimate = await db.food.create({
    data: {
      userId: null,
      name: `Curry ${tag} (estimate)`,
      servingSize: 100,
      servingUnit: "g",
      calories: 150,
      proteinGrams: 8,
      carbGrams: 10,
      fatGrams: 8,
      source: "ESTIMATE",
      sourceKey: `estimate:${userId}:${tag}`,
    },
  });
  const shake = await db.food.create({
    data: {
      userId,
      name: `Shake ${tag}`,
      servingSize: 1,
      servingUnit: "scoop",
      calories: 120,
      proteinGrams: 24,
      carbGrams: 3,
      fatGrams: 1,
    },
  });
  await db.meal.create({
    data: {
      userId,
      type: "DINNER",
      eatenAt: new Date("2026-12-01T19:00:00Z"),
      items: {
        create: [
          { foodId: estimate.id, quantity: 2, grams: 200 },
          { foodId: shake.id, quantity: 1.5 },
        ],
      },
    },
  });
  await db.savedMeal.create({
    data: { userId, name: `Usual ${tag}`, description: "shake", items: [] },
  });
  await db.weightLog.create({ data: { userId, weightKg: 80 } });
  await db.bodyMeasurement.create({ data: { userId, waistCm: 82 } });
  await db.nutritionProfile.create({
    data: {
      userId,
      sex: "MALE",
      birthYear: 1998,
      heightCm: 178,
      weightKg: 80,
      activityLevel: "MODERATE",
      goal: "MAINTAIN",
    },
  });
  await db.injury.create({ data: { userId, region: "KNEE" } });
  await db.deload.create({
    data: { userId, startDate: "2026-01-01", endDate: "2026-01-07" },
  });
  await db.excludedExercise.create({ data: { userId, name: "Burpee" } });
}

describe.skipIf(!process.env.TEST_DATABASE_URL)("account data", () => {
  let leaving: TestUser;
  let staying: TestUser;

  beforeAll(async () => {
    leaving = await createTestUser();
    staying = await createTestUser();
    await addEverything(leaving.id, `leaving-${leaving.id}`);
    await addEverything(staying.id, `staying-${staying.id}`);
  }, DB_TIMEOUT);

  afterAll(async () => {
    for (const user of [leaving, staying]) {
      if (!user) continue;
      // Ordered delete (custom exercises are RESTRICT-referenced).
      await db.$transaction(
        (tx) => deleteAccountData(tx, user.externalId!),
        DELETE_TX_OPTIONS,
      );
      await cleanupTestUser(user.id);
    }
  }, DB_TIMEOUT);

  it(
    "exports only the caller's rows, with the app's meal maths",
    async () => {
      const sets = await buildExport("sets", staying.id);
      expect(sets).toContain(`Workout staying-${staying.id}`);
      expect(sets).not.toContain(leaving.id);

      const meals = await buildExport("meals", staying.id);
      const lines = meals.trim().split("\r\n");
      expect(lines).toHaveLength(3); // header + 2 items
      // 2 × 150 kcal estimate, 1.5 × 120 kcal shake.
      expect(meals).toMatch(/Curry [^,]+,,200,300,16,20,16,/);
      expect(meals).toMatch(/Shake [^,]+,,,180,36,4\.5,1\.5,/);
    },
    DB_TIMEOUT,
  );

  it(
    "deletes every row the account owns and nothing else",
    async () => {
      expect(await rowsOwnedBy(leaving.id)).toBeGreaterThan(10);
      const before = await rowsOwnedBy(staying.id);

      const deleted = await db.$transaction(
        (tx) => deleteAccountData(tx, leaving.externalId!),
        DELETE_TX_OPTIONS,
      );

      expect(deleted).toBe(true);
      expect(await rowsOwnedBy(leaving.id)).toBe(0);
      expect(await rowsOwnedBy(staying.id)).toBe(before);
    },
    DB_TIMEOUT,
  );

  it(
    "is idempotent, and never matches an unknown or demo id",
    async () => {
      expect(
        await db.$transaction((tx) =>
          deleteAccountData(tx, leaving.externalId!),
        ),
      ).toBe(false);
      expect(
        await db.$transaction((tx) => deleteAccountData(tx, "user_nobody")),
      ).toBe(false);
    },
    DB_TIMEOUT,
  );
});
