import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";

vi.mock("@/lib/auth", () => ({ getCurrentUser: vi.fn() }));
vi.mock("@/lib/db", async () => {
  if (!process.env.TEST_DATABASE_URL) {
    return { db: {} };
  }
  return await vi.importActual("@/lib/db");
});

import { db } from "@/lib/db";
import { createTestUser, cleanupTestUser, mockAuthUser } from "../helpers";
import type { TestUser } from "../helpers";
import { curatedByKey } from "@/lib/nutrition/food-table";

import { POST as logMeal } from "@/app/api/nutrition/meals/route";
import {
  GET as listSaved,
  POST as saveMeal,
} from "@/app/api/nutrition/saved-meals/route";

const ctx = { params: Promise.resolve({}) };
const post = (url: string, body: unknown) =>
  new Request(`http://localhost${url}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });

const rotiItem = (grams: number) => ({
  name: "Roti",
  grams,
  source: "CURATED",
  sourceKey: "curated:roti",
  per100g: curatedByKey("roti")!.per100g,
  enabled: true,
});

/**
 * The nutrition engine against a real Postgres: shared reference foods are
 * created once and reused, meal items store grams, saved meals replay, and
 * ownership is enforced. Skipped without TEST_DATABASE_URL.
 */
describe.skipIf(!process.env.TEST_DATABASE_URL)("nutrition engine", () => {
  let me: TestUser;
  let other: TestUser;

  beforeEach(async () => {
    me = await createTestUser();
    other = await createTestUser();
    mockAuthUser(me);
  });

  afterEach(async () => {
    for (const user of [me, other]) {
      await db.meal.deleteMany({ where: { userId: user.id } });
      await db.food.deleteMany({
        where: { sourceKey: { startsWith: `estimate:${user.id}:` } },
      });
      await cleanupTestUser(user.id);
    }
  });

  it(
    "logs reviewed items against one shared reference row",
    { timeout: 60_000 },
    async () => {
      const body = {
        type: "LUNCH",
        eatenAt: new Date().toISOString(),
        description: "2 roti",
      };
      const first = await logMeal(
        post("/api/nutrition/meals", { ...body, items: [rotiItem(80)] }),
        ctx,
      );
      expect(first.status).toBe(201);
      const meal = await first.json();
      expect(Number(meal.items[0].grams)).toBe(80);
      expect(Number(meal.items[0].quantity)).toBeCloseTo(0.8);
      expect(meal.items[0].food).toMatchObject({
        sourceKey: "curated:roti",
        userId: null,
        source: "CURATED",
      });

      const second = await (
        await logMeal(
          post("/api/nutrition/meals", { ...body, items: [rotiItem(120)] }),
          ctx,
        )
      ).json();
      expect(second.items[0].foodId).toBe(meal.items[0].foodId);
      expect(
        await db.food.count({ where: { sourceKey: "curated:roti" } }),
      ).toBe(1);
    },
  );

  it(
    "saves a meal as regular, replays it, and tracks usage",
    { timeout: 60_000 },
    async () => {
      const meal = await (
        await logMeal(
          post("/api/nutrition/meals", {
            type: "BREAKFAST",
            eatenAt: new Date().toISOString(),
            description: "post workout roti",
            items: [rotiItem(80)],
          }),
          ctx,
        )
      ).json();

      const savedRes = await saveMeal(
        post("/api/nutrition/saved-meals", {
          name: "Post-workout",
          mealId: meal.id,
        }),
        ctx,
      );
      expect(savedRes.status).toBe(201);
      const saved = await savedRes.json();
      expect(saved.items[0]).toMatchObject({
        sourceKey: "curated:roti",
        grams: 80,
      });

      // Duplicate name (any case) is rejected.
      expect(
        (
          await saveMeal(
            post("/api/nutrition/saved-meals", {
              name: "POST-WORKOUT",
              mealId: meal.id,
            }),
            ctx,
          )
        ).status,
      ).toBe(409);

      await logMeal(
        post("/api/nutrition/meals", {
          type: "BREAKFAST",
          eatenAt: new Date().toISOString(),
          description: saved.description,
          items: saved.items,
          savedMealId: saved.id,
        }),
        ctx,
      );
      const [listed] = await (
        await listSaved(
          new Request("http://localhost/api/nutrition/saved-meals"),
          ctx,
        )
      ).json();
      expect(listed.timesUsed).toBe(1);
    },
  );

  it(
    "won't save another user's meal or an old-style meal",
    { timeout: 60_000 },
    async () => {
      const legacyFood = await db.food.create({
        data: {
          userId: other.id,
          name: `legacy ${other.id}`,
          source: "LEGACY",
          servingSize: 1,
          servingUnit: "serving",
          calories: 100,
          proteinGrams: 1,
          carbGrams: 1,
          fatGrams: 1,
        },
      });
      const theirs = await db.meal.create({
        data: {
          userId: other.id,
          type: "LUNCH",
          eatenAt: new Date(),
          items: { create: { foodId: legacyFood.id, quantity: 1 } },
        },
      });
      expect(
        (
          await saveMeal(
            post("/api/nutrition/saved-meals", {
              name: "Stolen",
              mealId: theirs.id,
            }),
            ctx,
          )
        ).status,
      ).toBe(404);

      mockAuthUser(other);
      const res = await saveMeal(
        post("/api/nutrition/saved-meals", { name: "Old", mealId: theirs.id }),
        ctx,
      );
      expect(res.status).toBe(400);
      expect((await res.json()).code).toBe("LEGACY_MEAL");

      await db.meal.delete({ where: { id: theirs.id } });
      await db.food.delete({ where: { id: legacyFood.id } });
    },
  );
});
