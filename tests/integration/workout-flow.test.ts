import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";

vi.mock("@/lib/auth", () => ({ getCurrentUser: vi.fn() }));
// Load the real DB client only when a test database is configured (CI or a
// local TEST_DATABASE_URL). Otherwise stub it so the module graph imports
// cleanly — vitest does not load .env, and src/lib/db.ts throws at load time
// when DATABASE_URL is absent. The describe.skipIf below then skips this
// suite, so the stub is never exercised.
vi.mock("@/lib/db", async () => {
  if (!process.env.TEST_DATABASE_URL) {
    return { db: {} };
  }
  return await vi.importActual("@/lib/db");
});

import { db } from "@/lib/db";
import { createTestUser, cleanupTestUser, mockAuthUser } from "../helpers";
import type { TestUser } from "../helpers";

import { POST as createTemplate } from "@/app/api/templates/route";
import { POST as createSession } from "@/app/api/workouts/sessions/route";
import { POST as addSet } from "@/app/api/workouts/exercises/[id]/sets/route";
import {
  GET as getSession,
  PATCH as updateSession,
} from "@/app/api/workouts/sessions/[id]/route";

const jsonHeaders = { "Content-Type": "application/json" };

/**
 * Full happy-path integration test for the workout flow:
 * create exercise -> create template -> start session from template ->
 * add a set -> complete session -> verify the recorded data.
 *
 * Gated behind TEST_DATABASE_URL; skipped cleanly when it is unset.
 */
describe.skipIf(!process.env.TEST_DATABASE_URL)("workout flow", () => {
  let user: TestUser;

  beforeEach(async () => {
    user = await createTestUser();
    mockAuthUser(user);
  });

  afterEach(async () => {
    // `cleanupTestUser` issues a plain `user.deleteMany`, and a user who owns
    // exercises referenced (RESTRICT) by their own templates/sessions cannot
    // be cascade-deleted in one statement — the exercise delete hits
    // TemplateExercise/WorkoutExercise BEFORE the referencing rows are gone.
    // Remove the user's data in FK-safe order first, then delete the user.
    await db.workoutTemplate.deleteMany({ where: { userId: user.id } });
    await db.workoutSession.deleteMany({ where: { userId: user.id } });
    await db.exercise.deleteMany({ where: { userId: user.id } });
    await cleanupTestUser(user.id);
  });

  // Integration tests hit a real (remote) Postgres, so give each test enough
  // headroom for connection + round trips; the 5s Vitest default is too short.
  it(
    "records a set, completes the session, and verifies the data",
    { timeout: 60_000 },
    async () => {
      // 1. Create an exercise owned by the user.
      const exercise = await db.exercise.create({
        data: {
          userId: user.id,
          name: "Bench Press",
          primaryMuscleGroup: "Chest",
        },
      });
      expect(exercise.id).toBeTruthy();

      // 2. Create a template linked to that exercise.
      const templateRes = await createTemplate(
        new Request("http://localhost/api/templates", {
          method: "POST",
          headers: jsonHeaders,
          body: JSON.stringify({
            name: "Push Day",
            exercises: [
              {
                exerciseId: exercise.id,
                targetSets: 3,
                targetRepsMin: 8,
                targetRepsMax: 10,
              },
            ],
          }),
        }),
        { params: Promise.resolve({}) },
      );
      expect(templateRes.status).toBe(201);
      const template = await templateRes.json();
      expect(template.templateExercises).toHaveLength(1);
      const templateId: string = template.id;

      // 3. Start a session from the template.
      const sessionRes = await createSession(
        new Request("http://localhost/api/workouts/sessions", {
          method: "POST",
          headers: jsonHeaders,
          body: JSON.stringify({ templateId }),
        }),
        { params: Promise.resolve({}) },
      );
      expect(sessionRes.status).toBe(201);
      const session = await sessionRes.json();
      expect(session.status).toBe("IN_PROGRESS");
      expect(session.workoutExercises).toHaveLength(1);
      const sessionId: string = session.id;
      const workoutExerciseId: string = session.workoutExercises[0].id;

      // 4. Add a set to the workout exercise.
      const setRes = await addSet(
        new Request(
          `http://localhost/api/workouts/exercises/${workoutExerciseId}/sets`,
          {
            method: "POST",
            headers: jsonHeaders,
            body: JSON.stringify({ order: 1, weightKg: 60, reps: 8 }),
          },
        ),
        { params: Promise.resolve({ id: workoutExerciseId }) },
      );
      expect(setRes.status).toBe(201);
      const setBody = await setRes.json();
      expect(setBody.id).toBeTruthy();

      // 5. Complete the session.
      const completeRes = await updateSession(
        new Request(`http://localhost/api/workouts/sessions/${sessionId}`, {
          method: "PATCH",
          headers: jsonHeaders,
          body: JSON.stringify({ status: "COMPLETED" }),
        }),
        { params: Promise.resolve({ id: sessionId }) },
      );
      expect(completeRes.status).toBe(200);
      const completed = await completeRes.json();
      expect(completed.status).toBe("COMPLETED");
      expect(completed.completedAt).toBeTruthy();

      // 6. Re-read the session and verify the recorded set.
      const getRes = await getSession(
        new Request(`http://localhost/api/workouts/sessions/${sessionId}`),
        { params: Promise.resolve({ id: sessionId }) },
      );
      expect(getRes.status).toBe(200);
      const fetched = await getRes.json();
      expect(fetched.workoutExercises[0].sets.length).toBeGreaterThanOrEqual(1);
      const firstSet = fetched.workoutExercises[0].sets[0];
      expect(Number(firstSet.weightKg)).toBe(60);
      expect(firstSet.reps).toBe(8);

      // 7. The template row still exists and belongs to the user.
      const templateRow = await db.workoutTemplate.findUnique({
        where: { id: templateId },
      });
      expect(templateRow).not.toBeNull();
      expect(templateRow!.userId).toBe(user.id);

      // Negative control: an unrelated user must not see the completed session.
      const secondUser = await createTestUser();
      try {
        mockAuthUser(secondUser);
        const foreignRes = await getSession(
          new Request(`http://localhost/api/workouts/sessions/${sessionId}`),
          { params: Promise.resolve({ id: sessionId }) },
        );
        expect(foreignRes.status).toBe(404);
      } finally {
        mockAuthUser(user);
        await cleanupTestUser(secondUser.id);
      }
    },
  );
});
