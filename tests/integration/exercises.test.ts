import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";

vi.mock("@/lib/auth", () => ({ getCurrentUser: vi.fn() }));
// See workout-flow.test.ts: stub the DB client when no test database is set,
// so the module graph imports cleanly and the suite below skips.
vi.mock("@/lib/db", async () => {
  if (!process.env.TEST_DATABASE_URL) {
    return { db: {} };
  }
  return await vi.importActual("@/lib/db");
});

import { db } from "@/lib/db";
import { createTestUser, cleanupTestUser, mockAuthUser } from "../helpers";
import type { TestUser } from "../helpers";

import { PATCH as patchExercise } from "@/app/api/exercises/[id]/route";
import { POST as cloneExercise } from "@/app/api/exercises/[id]/clone/route";
import {
  GET as getNote,
  PUT as putNote,
} from "@/app/api/exercises/[id]/note/route";
import { POST as addSet } from "@/app/api/workouts/exercises/[id]/sets/route";
import { PATCH as patchSet } from "@/app/api/workouts/sets/[id]/route";

const call = (
  handler: (
    req: Request,
    ctx: { params: Promise<Record<string, string>> },
  ) => Promise<Response>,
  id: string,
  method: string,
  body?: unknown,
) =>
  handler(
    new Request(`http://localhost/api/x/${id}`, {
      method,
      headers: { "Content-Type": "application/json" },
      body: body === undefined ? undefined : JSON.stringify(body),
    }),
    { params: Promise.resolve({ id }) },
  );

/**
 * Release 1 features against a real Postgres: exercise ownership rules for
 * edit / clone / form cues (incl. the case-insensitive name check and the
 * ExerciseNote unique key), and RPE round-tripping through the set routes.
 */
describe.skipIf(!process.env.TEST_DATABASE_URL)(
  "exercises: clone, rename, cues, RPE",
  () => {
    let me: TestUser;
    let other: TestUser;

    beforeEach(async () => {
      me = await createTestUser();
      other = await createTestUser();
      mockAuthUser(me);
    });

    afterEach(async () => {
      for (const user of [me, other]) {
        await db.workoutSession.deleteMany({ where: { userId: user.id } });
        await db.exercise.deleteMany({ where: { userId: user.id } });
        await cleanupTestUser(user.id);
      }
    });

    it(
      "clones, renames, and protects other users' exercises",
      { timeout: 60_000 },
      async () => {
        const mine = await db.exercise.create({
          data: {
            userId: me.id,
            name: `Bench ${me.id}`,
            primaryMuscleGroup: "Chest",
            secondaryMuscles: ["Triceps"],
          },
        });
        const theirs = await db.exercise.create({
          data: {
            userId: other.id,
            name: `Secret ${other.id}`,
            primaryMuscleGroup: "Back",
          },
        });

        const cloneRes = await call(cloneExercise, mine.id, "POST", {
          name: `Tempo ${me.id}`,
        });
        expect(cloneRes.status).toBe(201);
        const clone = await cloneRes.json();
        expect(clone.secondaryMuscles).toEqual(["Triceps"]);
        expect(clone.id).not.toBe(mine.id);

        // Case-insensitive duplicate check runs on Postgres, not in JS.
        const dupe = await call(patchExercise, clone.id, "PATCH", {
          name: `bench ${me.id}`.toUpperCase(),
        });
        expect(dupe.status).toBe(409);

        const renamed = await call(patchExercise, clone.id, "PATCH", {
          name: `Paused ${me.id}`,
        });
        expect(renamed.status).toBe(200);

        expect(
          (await call(patchExercise, theirs.id, "PATCH", { name: "Mine" }))
            .status,
        ).toBe(404);
        expect(
          (await call(cloneExercise, theirs.id, "POST", { name: "Copy" }))
            .status,
        ).toBe(404);
        expect((await call(getNote, theirs.id, "GET")).status).toBe(404);
      },
    );

    it(
      "upserts one form cue per user and exercise",
      { timeout: 60_000 },
      async () => {
        const ex = await db.exercise.create({
          data: {
            userId: me.id,
            name: `Squat ${me.id}`,
            primaryMuscleGroup: "Quads",
          },
        });

        await call(putNote, ex.id, "PUT", { cue: "Brace first" });
        await call(putNote, ex.id, "PUT", { cue: "Brace, then sit back" });
        expect(await db.exerciseNote.count({ where: { userId: me.id } })).toBe(
          1,
        );
        expect((await (await call(getNote, ex.id, "GET")).json()).cue).toBe(
          "Brace, then sit back",
        );

        await call(putNote, ex.id, "PUT", { cue: "" });
        expect(await db.exerciseNote.count({ where: { userId: me.id } })).toBe(
          0,
        );
      },
    );

    it(
      "stores, edits and clears RPE on a set",
      { timeout: 60_000 },
      async () => {
        const ex = await db.exercise.create({
          data: {
            userId: me.id,
            name: `Row ${me.id}`,
            primaryMuscleGroup: "Back",
          },
        });
        const session = await db.workoutSession.create({
          data: {
            userId: me.id,
            name: "Pull",
            workoutExercises: { create: { exerciseId: ex.id, order: 1 } },
          },
          include: { workoutExercises: true },
        });
        const weId = session.workoutExercises[0].id;

        const created = await (
          await call(addSet, weId, "POST", { weightKg: 60, reps: 8, rpe: 8.5 })
        ).json();
        expect(Number(created.rpe)).toBe(8.5);

        expect(
          (
            await call(addSet, weId, "POST", {
              weightKg: 60,
              reps: 8,
              rpe: 8.3,
            })
          ).status,
        ).toBe(400);

        const edited = await (
          await call(patchSet, created.id, "PATCH", { rpe: 9 })
        ).json();
        expect(Number(edited.rpe)).toBe(9);

        const cleared = await (
          await call(patchSet, created.id, "PATCH", { rpe: null })
        ).json();
        expect(cleared.rpe).toBeNull();
      },
    );
  },
);
