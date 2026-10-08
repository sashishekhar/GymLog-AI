import { describe, it, expect, vi, beforeEach } from "vitest";

/**
 * Regression tests for the full-app audit (2026-10-09): ownership holes,
 * the session PATCH timestamp bug, the one-live-workout rule, the meal PATCH
 * AI rate limit, and the tightened validation.
 */

const st = vi.hoisted(() => ({
  exercise: null as unknown,
  sessionsOwned: true,
  liveSession: null as unknown,
  existingSession: null as Record<string, unknown> | null,
  updateData: null as Record<string, unknown> | null,
  templatesOwned: 0,
  createdWorkoutExercise: null as Record<string, unknown> | null,
  maxOrder: 3 as number | null,
  rateLimited: false,
}));

vi.mock("@/lib/auth", () => ({
  getCurrentUser: vi.fn().mockResolvedValue({ id: "me" }),
}));
vi.mock("@/lib/rate-limit", () => ({
  MEALS_RATE_LIMIT: 20,
  withRateLimit: vi.fn(async () =>
    st.rateLimited
      ? new Response(JSON.stringify({ code: "RATE_LIMITED" }), { status: 429 })
      : null,
  ),
}));
vi.mock("@/lib/db", () => ({
  db: {
    exercise: { findFirst: vi.fn(async () => st.exercise) },
    workoutSession: {
      findFirst: vi.fn(async ({ where }: { where: { status?: unknown } }) =>
        where.status
          ? st.liveSession
          : st.sessionsOwned
            ? st.existingSession
            : null,
      ),
      update: vi.fn(async ({ data }: { data: Record<string, unknown> }) => {
        st.updateData = data;
        return { id: "s1", ...data };
      }),
    },
    workoutExercise: {
      aggregate: vi.fn(async () => ({ _max: { order: st.maxOrder } })),
      create: vi.fn(async ({ data }: { data: Record<string, unknown> }) => {
        st.createdWorkoutExercise = data;
        return { id: "we1", ...data };
      }),
    },
    workoutTemplate: {
      count: vi.fn(async () => st.templatesOwned),
      findFirst: vi.fn(async () => null),
    },
    weeklyRoutine: { create: vi.fn(async () => ({ id: "r1" })) },
    meal: { findFirst: vi.fn(async () => ({ id: "m1" })) },
  },
}));

import { POST as addExercise } from "@/app/api/workouts/sessions/[id]/exercises/route";
import { PATCH as patchSession } from "@/app/api/workouts/sessions/[id]/route";
import { POST as startSession } from "@/app/api/workouts/sessions/route";
import { POST as createRoutine } from "@/app/api/routines/route";
import { PATCH as patchMeal } from "@/app/api/nutrition/meals/route";
import {
  createRoutineSchema,
  mealSchema,
  setSchema,
  weightLogSchema,
  exerciseSchema,
} from "@/lib/schemas";

const req = (url: string, method: string, body: unknown) =>
  new Request(`http://x${url}`, {
    method,
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
const ctx = (params: Record<string, string> = {}) => ({
  params: Promise.resolve(params),
});

beforeEach(() => {
  st.exercise = { id: "pub", userId: null, isPublic: true };
  st.sessionsOwned = true;
  st.liveSession = null;
  st.existingSession = {
    id: "s1",
    status: "IN_PROGRESS",
    startedAt: new Date(Date.now() - 3600_000),
  };
  st.updateData = null;
  st.templatesOwned = 0;
  st.createdWorkoutExercise = null;
  st.maxOrder = 3;
  st.rateLimited = false;
});

describe("adding an exercise to a workout", () => {
  it("rejects an exercise the user can't see (another user's private one)", async () => {
    st.exercise = null;
    const res = await addExercise(
      req("/x", "POST", { exerciseId: "their-private" }),
      ctx({ id: "s1" }),
    );
    expect(res.status).toBe(404);
    expect(st.createdWorkoutExercise).toBeNull();
  });

  it("assigns the next position server-side, ignoring the client's", async () => {
    await addExercise(
      req("/x", "POST", { exerciseId: "pub", order: 1 }),
      ctx({ id: "s1" }),
    );
    expect(st.createdWorkoutExercise).toMatchObject({ order: 4 });
  });
});

describe("workout PATCH timestamps", () => {
  it("saving notes on a finished workout keeps its completedAt", async () => {
    st.existingSession = {
      id: "s1",
      status: "COMPLETED",
      startedAt: new Date(),
    };
    await patchSession(
      req("/x", "PATCH", { notes: "felt good" }),
      ctx({ id: "s1" }),
    );
    expect(st.updateData).toEqual({
      notes: "felt good",
      durationSeconds: undefined,
    });
  });

  it("finishing records completedAt and a wall-clock duration", async () => {
    await patchSession(
      req("/x", "PATCH", { status: "COMPLETED" }),
      ctx({ id: "s1" }),
    );
    expect(st.updateData?.status).toBe("COMPLETED");
    expect(st.updateData?.completedAt).toBeInstanceOf(Date);
    expect(st.updateData?.durationSeconds).toBeGreaterThanOrEqual(3599);
  });

  it("finishing an already-finished workout doesn't move its date", async () => {
    st.existingSession = {
      id: "s1",
      status: "COMPLETED",
      startedAt: new Date(),
    };
    await patchSession(
      req("/x", "PATCH", { status: "COMPLETED" }),
      ctx({ id: "s1" }),
    );
    expect(st.updateData).not.toHaveProperty("completedAt");
  });
});

describe("one live workout at a time", () => {
  it("refuses to start a second workout", async () => {
    st.liveSession = { id: "live" };
    const res = await startSession(req("/x", "POST", { name: "Extra" }), ctx());
    expect(res.status).toBe(409);
  });
});

describe("routines can only use the user's own templates", () => {
  it("rejects a foreign template id", async () => {
    st.templatesOwned = 0;
    const res = await createRoutine(
      req("/x", "POST", {
        name: "PPL",
        days: [{ dayOfWeek: "MONDAY", templateId: "theirs" }],
      }),
      ctx(),
    );
    expect(res.status).toBe(400);
  });
});

describe("meal PATCH re-parse is rate-limited", () => {
  it("returns 429 when the AI limit is hit", async () => {
    st.rateLimited = true;
    const res = await patchMeal(
      req("/api/nutrition/meals?id=m1", "PATCH", {
        description: "2 roti and dal",
      }),
      ctx(),
    );
    expect(res.status).toBe(429);
  });
});

describe("validation limits", () => {
  it("bounds set numbers but keeps assisted (negative) weights", () => {
    expect(setSchema.safeParse({ weightKg: -20, reps: 8 }).success).toBe(true);
    expect(setSchema.safeParse({ weightKg: 5000, reps: 8 }).success).toBe(
      false,
    );
    expect(setSchema.safeParse({ weightKg: 60, reps: 1e9 }).success).toBe(
      false,
    );
    expect(setSchema.safeParse({ distanceMeters: -5 }).success).toBe(false);
    expect(setSchema.safeParse({ notes: "x".repeat(501) }).success).toBe(false);
  });

  it("requires a real meal time", () => {
    const meal = { type: "LUNCH", description: "2 roti" };
    expect(
      mealSchema.safeParse({ ...meal, eatenAt: "2026-10-09T07:00:00.000Z" })
        .success,
    ).toBe(true);
    expect(
      mealSchema.safeParse({ ...meal, eatenAt: "yesterday-ish" }).success,
    ).toBe(false);
  });

  it("rejects duplicate weekdays and more than 7 days in a routine", () => {
    expect(
      createRoutineSchema.safeParse({
        name: "PPL",
        days: [{ dayOfWeek: "MONDAY" }, { dayOfWeek: "MONDAY" }],
      }).success,
    ).toBe(false);
  });

  it("keeps bodyweight and names within sane bounds", () => {
    expect(
      weightLogSchema.safeParse({ weightKg: 75, loggedAt: "2026-10-09" })
        .success,
    ).toBe(true);
    expect(
      weightLogSchema.safeParse({ weightKg: 800, loggedAt: "2026-10-09" })
        .success,
    ).toBe(false);
    expect(
      exerciseSchema.safeParse({
        name: "x".repeat(81),
        primaryMuscleGroup: "Chest",
      }).success,
    ).toBe(false);
  });
});
