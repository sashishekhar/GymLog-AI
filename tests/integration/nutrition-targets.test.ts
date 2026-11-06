import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";

vi.mock("@/lib/auth", () => ({ getCurrentUser: vi.fn() }));
// Real DB only when a test database is configured; see workout-flow.test.ts.
vi.mock("@/lib/db", async () => {
  if (!process.env.TEST_DATABASE_URL) {
    return { db: {} };
  }
  return await vi.importActual("@/lib/db");
});

import { db } from "@/lib/db";
import { createTestUser, cleanupTestUser, mockAuthUser } from "../helpers";
import type { TestUser } from "../helpers";
import { GET, PUT } from "@/app/api/nutrition/targets/route";

const ctx = { params: Promise.resolve({}) };
const put = (body: unknown) =>
  PUT(
    new Request("http://localhost/api/nutrition/targets", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    }) as never,
    ctx,
  );
const get = () =>
  GET(new Request("http://localhost/api/nutrition/targets") as never, ctx);

const profile = {
  sex: "MALE",
  birthYear: new Date().getFullYear() - 30,
  heightCm: 180,
  weightKg: 80,
  activityLevel: "MODERATE",
  goal: "MAINTAIN",
};

describe.skipIf(!process.env.TEST_DATABASE_URL)("nutrition targets API", () => {
  let user: TestUser;
  let other: TestUser;

  beforeEach(async () => {
    user = await createTestUser();
    other = await createTestUser();
    mockAuthUser(user);
  });

  afterEach(async () => {
    await cleanupTestUser(user.id);
    await cleanupTestUser(other.id);
  });

  it("has no targets until the user sets them up", async () => {
    const res = await get();
    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({
      profile: null,
      targets: null,
    });
  }, 30_000);

  it("saves the profile and returns targets, then updates it", async () => {
    const res = await put(profile);
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.profile).toMatchObject({ heightCm: 180, goal: "MAINTAIN" });
    expect(body.targets).toMatchObject({ calories: 2760, protein: 144 });

    const cut = await (await put({ ...profile, goal: "CUT" })).json();
    expect(cut.targets.calories).toBe(2210);
    expect(
      await db.nutritionProfile.count({ where: { userId: user.id } }),
    ).toBe(1);
  }, 30_000);

  it("uses the latest weigh-in over the profile's weight", async () => {
    await put(profile);
    await db.weightLog.createMany({
      data: [
        { userId: user.id, weightKg: 90, loggedAt: new Date("2026-01-01") },
        { userId: user.id, weightKg: 70, loggedAt: new Date("2026-06-01") },
      ],
    });
    const body = await (await get()).json();
    expect(body.weightKg).toBe(70);
    // 1680 BMR × 1.55 = 2604 → 2600; 70 kg × 1.8 = 126 g protein.
    expect(body.targets).toMatchObject({ calories: 2600, protein: 126 });
  }, 30_000);

  it("rejects an invalid profile without saving", async () => {
    const res = await put({ ...profile, heightCm: 20 });
    expect(res.status).toBe(400);
    expect(
      await db.nutritionProfile.count({ where: { userId: user.id } }),
    ).toBe(0);
  }, 30_000);

  it("keeps each user's profile to themselves", async () => {
    await put(profile);
    mockAuthUser(other);
    expect((await (await get()).json()).profile).toBeNull();
  }, 30_000);
});
