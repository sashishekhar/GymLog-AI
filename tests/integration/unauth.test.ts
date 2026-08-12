import { describe, it, expect, vi, beforeEach } from "vitest";
vi.mock("@/lib/auth", () => ({ getCurrentUser: vi.fn() }));
// Every handler throws `UnauthorizedError` from getCurrentUser BEFORE touching
// the database, so the db client is never exercised. Mocking it keeps the
// module graph free of the "DATABASE_URL is not set" load-time check in
// src/lib/db.ts, so the file still imports cleanly when TEST_DATABASE_URL is
// absent (vitest does not load .env into process.env).
vi.mock("@/lib/db", () => ({ db: {} }));

import { mockUnauthenticated } from "../helpers";

import { GET as ListSessions } from "@/app/api/workouts/sessions/route";
import { GET as GetSession } from "@/app/api/workouts/sessions/[id]/route";
import { GET as ListTemplates } from "@/app/api/templates/route";
import { GET as ListExercises } from "@/app/api/exercises/route";
import { GET as Overview } from "@/app/api/analytics/overview/route";
import { GET as RoutineToday } from "@/app/api/routines/today/route";
import { POST as PostMeal } from "@/app/api/nutrition/meals/route";

/**
 * Asserts the handler response is a 401 with the UNAUTHENTICATED code
 * (mapped by `withApi` from the thrown `UnauthorizedError`) — not a 500.
 */
async function expectUnauthenticated(res: Response) {
  expect(res.status).toBe(401);
  const body = await res.json();
  expect(body).toMatchObject({ code: "UNAUTHENTICATED" });
}

// No DB needed: both @/lib/auth and @/lib/db are mocked, and every handler
// throws from getCurrentUser before touching the database — so this suite runs
// on every `npm test`, not just when TEST_DATABASE_URL is set.
describe("unauthenticated", () => {
  beforeEach(() => {
    mockUnauthenticated();
    // The meals POST parses/validates the body, runs the Gemini parse (which
    // short-circuits to a fallback when no key is present), then calls
    // getCurrentUser. Ensure no real AI call can happen during the test.
    process.env.GEMINI_API_KEY = "";
  });

  const emptyContext = { params: Promise.resolve({}) };

  it("GET /api/workouts/sessions returns 401 UNAUTHENTICATED", async () => {
    const res = await ListSessions(
      new Request("http://localhost/api/workouts/sessions"),
      emptyContext,
    );
    await expectUnauthenticated(res);
  });

  it("GET /api/workouts/sessions/:id returns 401 UNAUTHENTICATED", async () => {
    const res = await GetSession(
      new Request("http://localhost/api/workouts/sessions/x"),
      { params: Promise.resolve({ id: "x" }) },
    );
    await expectUnauthenticated(res);
  });

  it("GET /api/templates returns 401 UNAUTHENTICATED", async () => {
    const res = await ListTemplates(
      new Request("http://localhost/api/templates"),
      emptyContext,
    );
    await expectUnauthenticated(res);
  });

  it("GET /api/exercises returns 401 UNAUTHENTICATED", async () => {
    const res = await ListExercises(
      new Request("http://localhost/api/exercises"),
      emptyContext,
    );
    await expectUnauthenticated(res);
  });

  it("GET /api/analytics/overview returns 401 UNAUTHENTICATED", async () => {
    const res = await Overview(
      new Request("http://localhost/api/analytics/overview"),
      emptyContext,
    );
    await expectUnauthenticated(res);
  });

  it("GET /api/routines/today returns 401 UNAUTHENTICATED", async () => {
    const res = await RoutineToday(
      new Request("http://localhost/api/routines/today"),
      emptyContext,
    );
    await expectUnauthenticated(res);
  });

  it("POST /api/nutrition/meals returns 401 UNAUTHENTICATED", async () => {
    const res = await PostMeal(
      new Request("http://localhost/api/nutrition/meals", {
        method: "POST",
        body: JSON.stringify({
          type: "LUNCH",
          eatenAt: "2026-08-10T12:00:00",
          description: "Grilled chicken with rice and vegetables",
        }),
      }),
      emptyContext,
    );
    await expectUnauthenticated(res);
  });
});
