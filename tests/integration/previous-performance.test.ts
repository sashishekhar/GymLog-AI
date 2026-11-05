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

import { POST as createSession } from "@/app/api/workouts/sessions/route";
import { PATCH as updateSession } from "@/app/api/workouts/sessions/[id]/route";
import { POST as addExercise } from "@/app/api/workouts/sessions/[id]/exercises/route";
import { POST as addSet } from "@/app/api/workouts/exercises/[id]/sets/route";
import { GET as getPrevious } from "@/app/api/workouts/exercises/[id]/previous/route";

const jsonHeaders = { "Content-Type": "application/json" };
const ctx = (params: Record<string, string>) => ({
  params: Promise.resolve(params),
});
const json = (method: string, body: unknown) =>
  new Request("http://localhost/api", {
    method,
    headers: jsonHeaders,
    body: JSON.stringify(body),
  });

type Previous = {
  sets: Array<{ weightKg: string | null; reps: number | null; order: number }>;
  sessionName: string | null;
};

/**
 * GET /api/workouts/exercises/[id]/previous — the "Last time" line in the
 * active workout. Exercises are added by hand here, as the user does
 * outside a template.
 */
describe.skipIf(!process.env.TEST_DATABASE_URL)("previous performance", () => {
  let user: TestUser;
  let exerciseId: string;

  beforeEach(async () => {
    user = await createTestUser();
    mockAuthUser(user);
    const exercise = await db.exercise.create({
      data: { userId: user.id, name: "Cable Fly", primaryMuscleGroup: "Chest" },
    });
    exerciseId = exercise.id;
  });

  afterEach(async () => {
    await db.workoutSession.deleteMany({ where: { userId: user.id } });
    await db.exercise.deleteMany({ where: { userId: user.id } });
    await cleanupTestUser(user.id);
  });

  async function startWorkout(name: string) {
    const res = await createSession(json("POST", { name }) as never, ctx({}));
    expect(res.status).toBe(201);
    return ((await res.json()) as { id: string }).id;
  }

  async function addToWorkout(sessionId: string) {
    const res = await addExercise(
      json("POST", { exerciseId }) as never,
      ctx({ id: sessionId }),
    );
    expect(res.status).toBe(201);
    return ((await res.json()) as { id: string }).id;
  }

  async function logSet(
    workoutExerciseId: string,
    weightKg: number,
    reps: number,
    isWarmup = false,
  ) {
    const res = await addSet(
      json("POST", { weightKg, reps, isWarmup }) as never,
      ctx({ id: workoutExerciseId }),
    );
    expect(res.status).toBe(201);
  }

  async function finish(sessionId: string) {
    const res = await updateSession(
      json("PATCH", { status: "COMPLETED" }) as never,
      ctx({ id: sessionId }),
    );
    expect(res.status).toBe(200);
  }

  async function previous() {
    const res = await getPrevious(
      new Request("http://localhost/api") as never,
      ctx({ id: exerciseId }),
    );
    expect(res.status).toBe(200);
    return (await res.json()) as Previous;
  }

  const summary = (p: Previous) =>
    p.sets.map((s) => `${Number(s.weightKg)}x${s.reps}`);

  /** A finished workout where the exercise was logged. */
  async function loggedWorkout(name: string, sets: Array<[number, number]>) {
    const sessionId = await startWorkout(name);
    const entryId = await addToWorkout(sessionId);
    for (const [weight, reps] of sets) await logSet(entryId, weight, reps);
    await finish(sessionId);
    return sessionId;
  }

  it("skips a later workout where the exercise was added but not logged", async () => {
    await loggedWorkout("Push A", [
      [20, 10],
      [20, 9],
    ]);

    const skipped = await startWorkout("Push B");
    await addToWorkout(skipped);
    await finish(skipped);

    const result = await previous();
    expect(result.sessionName).toBe("Push A");
    expect(summary(result)).toEqual(["20x10", "20x9"]);
  }, 30_000);

  it("skips a workout where only warm-ups were logged", async () => {
    await loggedWorkout("Push A", [[22.5, 8]]);

    const warmupOnly = await startWorkout("Push B");
    const entryId = await addToWorkout(warmupOnly);
    await logSet(entryId, 10, 12, true);
    await finish(warmupOnly);

    const result = await previous();
    expect(result.sessionName).toBe("Push A");
    expect(summary(result)).toEqual(["22.5x8"]);
  }, 30_000);

  it("joins the sets when the exercise was added twice in one workout", async () => {
    const sessionId = await startWorkout("Push A");
    const first = await addToWorkout(sessionId);
    const second = await addToWorkout(sessionId);
    await logSet(first, 20, 10);
    await logSet(second, 25, 6);
    await finish(sessionId);

    const result = await previous();
    expect(summary(result)).toEqual(["20x10", "25x6"]);
    expect(result.sets.map((s) => s.order)).toEqual([1, 2]);
  }, 30_000);

  it("prefers the newest workout over an older one with no finish time", async () => {
    // Older sessions can have completedAt = null (cleared by an earlier
    // PATCH bug); they must not outrank newer workouts.
    const old = await loggedWorkout("Old", [[5, 5]]);
    await db.workoutSession.update({
      where: { id: old },
      data: { completedAt: null, startedAt: new Date("2026-01-01") },
    });
    await loggedWorkout("Recent", [[30, 6]]);

    const result = await previous();
    expect(result.sessionName).toBe("Recent");
    expect(summary(result)).toEqual(["30x6"]);
  }, 30_000);

  it("returns no sets for an exercise never logged", async () => {
    const result = await previous();
    expect(result.sets).toEqual([]);
    expect(result.sessionName).toBeNull();
  }, 30_000);
});
