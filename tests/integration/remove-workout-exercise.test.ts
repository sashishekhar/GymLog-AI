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
import { DELETE as removeExercise } from "@/app/api/workouts/exercises/[id]/route";

const ctx = (params: Record<string, string>) => ({
  params: Promise.resolve(params),
});
const json = (method: string, body?: unknown) =>
  new Request("http://localhost/api", {
    method,
    headers: { "Content-Type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
  });

/** DELETE /api/workouts/exercises/[id] — "Remove from workout". */
describe.skipIf(!process.env.TEST_DATABASE_URL)(
  "remove exercise from workout",
  () => {
    let owner: TestUser;
    let other: TestUser;
    let sessionId: string;
    let entryId: string;

    beforeEach(async () => {
      owner = await createTestUser();
      other = await createTestUser();
      mockAuthUser(owner);

      const exercise = await db.exercise.create({
        data: {
          userId: owner.id,
          name: "Cable Fly",
          primaryMuscleGroup: "Chest",
        },
      });
      const started = await createSession(
        json("POST", { name: "Push" }) as never,
        ctx({}),
      );
      sessionId = ((await started.json()) as { id: string }).id;
      const added = await addExercise(
        json("POST", { exerciseId: exercise.id }) as never,
        ctx({ id: sessionId }),
      );
      entryId = ((await added.json()) as { id: string }).id;
      await addSet(
        json("POST", { weightKg: 20, reps: 10 }) as never,
        ctx({ id: entryId }),
      );
    }, 30_000);

    afterEach(async () => {
      for (const user of [owner, other]) {
        await db.workoutSession.deleteMany({ where: { userId: user.id } });
        await db.exercise.deleteMany({ where: { userId: user.id } });
        await cleanupTestUser(user.id);
      }
    }, 30_000);

    const remove = (id: string) =>
      removeExercise(json("DELETE") as never, ctx({ id }));

    it("removes the exercise and its sets from a live workout", async () => {
      const res = await remove(entryId);
      expect(res.status).toBe(200);

      expect(await db.workoutExercise.count({ where: { id: entryId } })).toBe(
        0,
      );
      expect(
        await db.workoutSet.count({ where: { workoutExerciseId: entryId } }),
      ).toBe(0);
      // The workout itself stays.
      expect(await db.workoutSession.count({ where: { id: sessionId } })).toBe(
        1,
      );
    }, 30_000);

    it("returns 404 for another user's workout", async () => {
      mockAuthUser(other);
      const res = await remove(entryId);
      expect(res.status).toBe(404);
      expect(await db.workoutExercise.count({ where: { id: entryId } })).toBe(
        1,
      );
    }, 30_000);

    it("refuses to edit a finished workout", async () => {
      await updateSession(
        json("PATCH", { status: "COMPLETED" }) as never,
        ctx({ id: sessionId }),
      );
      const res = await remove(entryId);
      expect(res.status).toBe(409);
      expect(await db.workoutExercise.count({ where: { id: entryId } })).toBe(
        1,
      );
    }, 30_000);
  },
);
