import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";

/**
 * Option A fixes: the day-boundary routes use the USER'S timezone, the first
 * sign-in race resolves to the winning row, and a duplicate write says so.
 */

const state = vi.hoisted(() => ({
  userCreate: vi.fn(),
  userFindUnique: vi.fn(),
  mealFindMany: vi.fn(async () => []),
  routine: null as unknown,
}));

vi.mock("@clerk/nextjs/server", () => ({
  auth: vi.fn(async () => ({ userId: "clerk_123" })),
  clerkClient: vi.fn(async () => ({
    users: {
      getUser: vi.fn(async () => ({
        emailAddresses: [{ emailAddress: "a@b.c" }],
        firstName: "A",
        lastName: "B",
        imageUrl: null,
      })),
    },
  })),
}));

vi.mock("@/lib/db", () => ({
  db: {
    user: { findUnique: state.userFindUnique, create: state.userCreate },
    meal: { findMany: state.mealFindMany },
    weeklyRoutine: { findFirst: vi.fn(async () => state.routine) },
    workoutSession: { findFirst: vi.fn(async () => null) },
    deload: { findFirst: vi.fn(async () => null) },
  },
}));

import { getCurrentUser } from "@/lib/auth";
import { apiError } from "@/lib/api-helpers";
import { GET as getMeals } from "@/app/api/nutrition/meals/route";
import { GET as getToday } from "@/app/api/routines/today/route";

const ctx = { params: Promise.resolve({}) };

beforeEach(() => {
  state.userCreate.mockReset();
  state.userFindUnique.mockReset();
  state.mealFindMany.mockClear();
});
afterEach(() => vi.useRealTimers());

describe("getCurrentUser first sign-in race", () => {
  it("returns the row a parallel request created instead of failing", async () => {
    const winner = { id: "u1", externalId: "clerk_123" };
    state.userFindUnique
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce(winner);
    state.userCreate.mockRejectedValueOnce(
      Object.assign(new Error("unique"), { code: "P2002" }),
    );

    await expect(getCurrentUser()).resolves.toBe(winner);
  });

  it("still surfaces other database errors", async () => {
    state.userFindUnique.mockResolvedValue(null);
    state.userCreate.mockRejectedValueOnce(new Error("connection lost"));
    await expect(getCurrentUser()).rejects.toThrow("connection lost");
  });
});

describe("apiError", () => {
  it("says a duplicate already exists, and keeps 'in use' for foreign keys", async () => {
    const dup = await apiError({ code: "P2002" }).json();
    const fk = await apiError({ code: "P2003" }).json();
    expect(dup.error).toMatch(/already exists/);
    expect(fk.error).toMatch(/in use/);
  });
});

describe("day boundaries use the user's timezone", () => {
  beforeEach(() => {
    state.userFindUnique.mockResolvedValue({ id: "u1" });
  });

  it("GET meals?date= queries the user's calendar day", async () => {
    await getMeals(
      new Request("http://x/api/nutrition/meals?date=2026-10-08&tz=-330"),
      ctx,
    );
    const where = (
      state.mealFindMany.mock.calls[0] as unknown as [
        { where: { eatenAt: { gte: Date; lt: Date } } },
      ]
    )[0].where;
    expect(where.eatenAt.gte.toISOString()).toBe("2026-10-07T18:30:00.000Z");
    expect(where.eatenAt.lt.toISOString()).toBe("2026-10-08T18:30:00.000Z");
  });

  it("GET routines/today picks the user's weekday", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2026-10-05T20:00:00Z")); // Mon 20:00 UTC = Tue 01:30 IST
    state.routine = {
      id: "r1",
      name: "PPL",
      summaryDay: "SUNDAY",
      days: [
        { dayOfWeek: "MONDAY", isRestDay: false, workoutTemplate: null },
        { dayOfWeek: "TUESDAY", isRestDay: true, workoutTemplate: null },
      ],
    };

    const india = await (
      await getToday(new Request("http://x/api/routines/today?tz=-330"), ctx)
    ).json();
    const utc = await (
      await getToday(new Request("http://x/api/routines/today"), ctx)
    ).json();
    expect(india.isRestDay).toBe(true); // Tuesday's rest day
    expect(utc.isRestDay).toBe(false); // still Monday in UTC
  });
});
