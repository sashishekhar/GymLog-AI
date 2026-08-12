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
import {
  createTestUser,
  cleanupTestUser,
  mockAuthUser,
  type TestUser,
} from "../helpers";
import { GET as GetSession } from "@/app/api/workouts/sessions/[id]/route";
import { POST as CreateSession } from "@/app/api/workouts/sessions/route";
import { POST as CreateTemplate } from "@/app/api/templates/route";

const SESSIONS_URL = "http://localhost/api/workouts/sessions";
const TEMPLATES_URL = "http://localhost/api/templates";

/** Builds a Request with a JSON body (used by the POST handlers). */
function jsonRequest(url: string, body: unknown): Request {
  return new Request(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}

/** The withApi-wrapped handlers require a context; POST routes ignore params. */
const EMPTY_CONTEXT = { params: Promise.resolve({} as Record<string, string>) };

// The serverless test database can cold-start slowly; give hooks/tests room.
const DB_TIMEOUT = 60_000;

describe.skipIf(!process.env.TEST_DATABASE_URL)("authz", () => {
  let owner: TestUser;
  let attacker: TestUser;

  beforeEach(async () => {
    owner = await createTestUser();
    attacker = await createTestUser();
    // The "current user" for every request in these tests is the attacker.
    mockAuthUser({ id: attacker.id });
  }, DB_TIMEOUT);

  afterEach(async () => {
    // TemplateExercise.exerciseId is onDelete: Restrict, so a template that
    // references a user's exercise must be removed (cascading its template
    // exercises) before the user-cascade can delete the exercise itself.
    await db.workoutTemplate.deleteMany({
      where: { userId: { in: [owner.id, attacker.id] } },
    });
    await cleanupTestUser(owner.id);
    await cleanupTestUser(attacker.id);
  }, DB_TIMEOUT);

  it(
    "returns 404 when the attacker reads the owner's session (IDOR)",
    async () => {
      const session = await db.workoutSession.create({
        data: {
          userId: owner.id,
          name: "Owner session",
          status: "IN_PROGRESS",
        },
      });

      const res = await GetSession(
        new Request(`${SESSIONS_URL}/${session.id}`),
        { params: Promise.resolve({ id: session.id }) },
      );

      expect(res.status).toBe(404);
      const body = await res.json();
      expect(body.code).toBe("NOT_FOUND");
    },
    DB_TIMEOUT,
  );

  it(
    "allows a user to read their own session (positive control)",
    async () => {
      const session = await db.workoutSession.create({
        data: {
          userId: attacker.id,
          name: "Attacker session",
          status: "IN_PROGRESS",
        },
      });

      const res = await GetSession(
        new Request(`${SESSIONS_URL}/${session.id}`),
        { params: Promise.resolve({ id: session.id }) },
      );

      expect(res.status).toBe(200);
      const body = await res.json();
      expect(body.id).toBe(session.id);
    },
    DB_TIMEOUT,
  );

  it(
    "rejects instantiating a session from a foreign template without persisting a row",
    async () => {
      const template = await db.workoutTemplate.create({
        data: { userId: owner.id, name: "Owner tpl" },
      });

      const res = await CreateSession(
        jsonRequest(SESSIONS_URL, { templateId: template.id }),
        EMPTY_CONTEXT,
      );

      expect(res.status).toBe(400);
      const body = await res.json();
      expect(body.error).toBe("Template not found");

      const count = await db.workoutSession.count({
        where: { userId: attacker.id },
      });
      expect(count).toBe(0);
    },
    DB_TIMEOUT,
  );

  it(
    "rejects a template that links a foreign exercise",
    async () => {
      const exercise = await db.exercise.create({
        data: {
          userId: owner.id,
          name: "Owner exercise",
          primaryMuscleGroup: "Chest",
        },
      });

      const res = await CreateTemplate(
        jsonRequest(TEMPLATES_URL, {
          name: "Bad tpl",
          exercises: [{ exerciseId: exercise.id }],
        }),
        EMPTY_CONTEXT,
      );

      expect(res.status).toBe(400);
      const body = await res.json();
      expect(body.error).toContain("Invalid exercise ID");

      // The rejected template must not have been persisted either.
      const templateCount = await db.workoutTemplate.count({
        where: { userId: attacker.id },
      });
      expect(templateCount).toBe(0);
    },
    DB_TIMEOUT,
  );

  it(
    "allows a template that links the user's own exercise",
    async () => {
      const exercise = await db.exercise.create({
        data: {
          userId: attacker.id,
          name: "Attacker exercise",
          primaryMuscleGroup: "Chest",
        },
      });

      const res = await CreateTemplate(
        jsonRequest(TEMPLATES_URL, {
          name: "Good tpl",
          exercises: [{ exerciseId: exercise.id }],
        }),
        EMPTY_CONTEXT,
      );

      expect(res.status).toBe(201);
      const body = await res.json();
      expect(body.templateExercises).toHaveLength(1);
    },
    DB_TIMEOUT,
  );
});
