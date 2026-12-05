import {
  afterAll,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";

/**
 * Tenant isolation, end to end. Two demo visitors (A, B) and one real
 * account (R) each try to read, change and delete each other's records
 * through the real route handlers, with the REAL getCurrentUser() deciding
 * who they are (only Clerk's auth() and Next's cookies() are mocked).
 */

const clerk = vi.hoisted(() => ({ userId: null as string | null }));
vi.mock("@clerk/nextjs/server", () => ({
  auth: vi.fn(async () => ({ userId: clerk.userId })),
  clerkClient: vi.fn(),
}));
const browser = vi.hoisted(() => ({ jar: new Map<string, string>() }));
vi.mock("next/headers", () => ({
  cookies: vi.fn(async () => ({
    get: (name: string) =>
      browser.jar.has(name)
        ? { name, value: browser.jar.get(name)! }
        : undefined,
    set: (name: string, value: string, options?: { maxAge?: number }) => {
      if (options?.maxAge === 0) browser.jar.delete(name);
      else browser.jar.set(name, value);
    },
  })),
}));
vi.mock("@/lib/db", async () => {
  if (!process.env.TEST_DATABASE_URL) return { db: {} };
  return await vi.importActual("@/lib/db");
});

import { db } from "@/lib/db";
import { createDemoSession } from "@/lib/demo/session";
import * as sessionsRoute from "@/app/api/workouts/sessions/route";
import * as sessionRoute from "@/app/api/workouts/sessions/[id]/route";
import * as setRoute from "@/app/api/workouts/sets/[id]/route";
import * as templatesRoute from "@/app/api/templates/route";
import * as templateRoute from "@/app/api/templates/[id]/route";
import * as templateShareRoute from "@/app/api/templates/[id]/share/route";
import * as routinesRoute from "@/app/api/routines/route";
import * as routineRoute from "@/app/api/routines/[id]/route";
import * as routineShareRoute from "@/app/api/routines/[id]/share/route";
import * as exercisesRoute from "@/app/api/exercises/route";
import * as exerciseRoute from "@/app/api/exercises/[id]/route";
import * as weightRoute from "@/app/api/weight/route";
import * as bodyRoute from "@/app/api/body-measurement/route";
import * as mealsRoute from "@/app/api/nutrition/meals/route";
import * as prsRoute from "@/app/api/analytics/prs/route";
import { cleanupTestUser, createTestUser, type TestUser } from "../helpers";
import { cleanupDemoSessions, demoRequest } from "../demo-helpers";

const DB_TIMEOUT = 120_000;
const COOKIE = "gymlog-demo";

type Handler = (
  req: Request,
  ctx: { params: Promise<Record<string, string>> },
) => Promise<Response>;

interface Tenant {
  label: string;
  token?: string;
  externalId?: string | null;
  userId: string;
  sessionIds: string[];
  setIds: string[];
  templateIds: string[];
  routineIds: string[];
  mealIds: string[];
  weightIds: string[];
  exerciseIds: string[];
}

async function snapshot(label: string, userId: string): Promise<Tenant> {
  const [sessions, sets, templates, routines, meals, weights, exercises] =
    await Promise.all([
      db.workoutSession.findMany({ where: { userId }, select: { id: true } }),
      db.workoutSet.findMany({
        where: { workoutExercise: { workoutSession: { userId } } },
        select: { id: true },
      }),
      db.workoutTemplate.findMany({ where: { userId }, select: { id: true } }),
      db.weeklyRoutine.findMany({ where: { userId }, select: { id: true } }),
      db.meal.findMany({ where: { userId }, select: { id: true } }),
      db.weightLog.findMany({ where: { userId }, select: { id: true } }),
      db.exercise.findMany({ where: { userId }, select: { id: true } }),
    ]);
  const ids = (rows: Array<{ id: string }>) => rows.map((row) => row.id);
  return {
    label,
    userId,
    sessionIds: ids(sessions),
    setIds: ids(sets),
    templateIds: ids(templates),
    routineIds: ids(routines),
    mealIds: ids(meals),
    weightIds: ids(weights),
    exerciseIds: ids(exercises),
  };
}

/** Every record id a tenant owns, for "never appears in a response" checks. */
const allIds = (t: Tenant) => [
  t.userId,
  ...t.sessionIds,
  ...t.setIds,
  ...t.templateIds,
  ...t.routineIds,
  ...t.mealIds,
  ...t.weightIds,
  ...t.exerciseIds,
];

function actAs(tenant: Tenant) {
  browser.jar.clear();
  clerk.userId = null;
  if (tenant.token) browser.jar.set(COOKIE, tenant.token);
  if (tenant.externalId) clerk.userId = tenant.externalId;
}

async function call(
  handler: Handler,
  path: string,
  init: {
    method?: string;
    body?: unknown;
    params?: Record<string, string>;
  } = {},
) {
  const res = await handler(demoRequest(path, init), {
    params: Promise.resolve(init.params ?? {}),
  });
  const text = await res.text();
  return { status: res.status, text, json: text ? JSON.parse(text) : null };
}

describe.skipIf(!process.env.TEST_DATABASE_URL)("demo tenant isolation", () => {
  let A: Tenant;
  let B: Tenant;
  let R: Tenant;
  let realUser: TestUser;
  const tokens: string[] = [];

  beforeAll(async () => {
    process.env.DEMO_ENABLED = "true";
    vi.spyOn(console, "info").mockImplementation(() => {});

    const a = await createDemoSession();
    const b = await createDemoSession();
    tokens.push(a.token, b.token);
    A = { ...(await snapshot("A", a.userId)), token: a.token };
    B = { ...(await snapshot("B", b.userId)), token: b.token };

    // A real account with its own private data, including a custom exercise.
    realUser = await createTestUser();
    const exercise = await db.exercise.create({
      data: {
        userId: realUser.id,
        name: `Owner Secret Lift ${Date.now()}`,
        primaryMuscleGroup: "Chest",
      },
    });
    const session = await db.workoutSession.create({
      data: {
        userId: realUser.id,
        name: "Owner's workout",
        status: "COMPLETED",
        workoutExercises: {
          create: {
            exerciseId: exercise.id,
            order: 1,
            sets: { create: { order: 1, weightKg: 100, reps: 5 } },
          },
        },
      },
    });
    await db.weightLog.create({ data: { userId: realUser.id, weightKg: 90 } });
    await db.workoutTemplate.create({
      data: { userId: realUser.id, name: "Owner's template" },
    });
    void session;
    R = {
      ...(await snapshot("R", realUser.id)),
      externalId: realUser.externalId,
    };
  }, DB_TIMEOUT);

  afterAll(async () => {
    delete process.env.DEMO_ENABLED;
    await cleanupDemoSessions({ tokens });
    await db.workoutSession.deleteMany({ where: { userId: realUser.id } });
    await db.workoutTemplate.deleteMany({ where: { userId: realUser.id } });
    await cleanupTestUser(realUser.id);
  }, DB_TIMEOUT);

  beforeEach(() => {
    browser.jar.clear();
    clerk.userId = null;
  });

  it("gives each visitor a separate, seeded workspace", () => {
    expect(A.userId).not.toBe(B.userId);
    expect(A.sessionIds.length).toBeGreaterThan(0);
    expect(A.sessionIds).not.toEqual(B.sessionIds);
  });

  it(
    "list endpoints only ever return the caller's own records",
    async () => {
      const lists: Array<[Handler, string]> = [
        [sessionsRoute.GET, "/api/workouts/sessions"],
        [templatesRoute.GET, "/api/templates"],
        [routinesRoute.GET, "/api/routines"],
        [exercisesRoute.GET, "/api/exercises"],
        [weightRoute.GET, "/api/weight"],
        [bodyRoute.GET, "/api/body-measurement"],
        [prsRoute.GET, "/api/analytics/prs"],
      ];
      for (const [me, others] of [
        [A, [B, R]],
        [B, [A, R]],
        [R, [A, B]],
      ] as const) {
        actAs(me);
        for (const [handler, path] of lists) {
          const { status, text } = await call(handler, path);
          expect(status, `${me.label} ${path}`).toBe(200);
          for (const other of others) {
            for (const id of allIds(other)) {
              expect(
                text,
                `${me.label} saw ${other.label}'s ${id} via ${path}`,
              ).not.toContain(id);
            }
          }
        }
      }
    },
    DB_TIMEOUT,
  );

  it(
    "a demo visitor can't read, change or delete another visitor's records",
    async () => {
      actAs(A);
      const attempts: Array<[string, Promise<{ status: number }>]> = [
        [
          "read workout",
          call(sessionRoute.GET, "/x", { params: { id: B.sessionIds[0] } }),
        ],
        [
          "edit workout",
          call(sessionRoute.PATCH, "/x", {
            method: "PATCH",
            params: { id: B.sessionIds[0] },
            body: { notes: "pwned" },
          }),
        ],
        [
          "delete workout",
          call(sessionRoute.DELETE, "/x", {
            method: "DELETE",
            params: { id: B.sessionIds[0] },
          }),
        ],
        [
          "edit set",
          call(setRoute.PATCH, "/x", {
            method: "PATCH",
            params: { id: B.setIds[0] },
            body: { reps: 99 },
          }),
        ],
        [
          "delete set",
          call(setRoute.DELETE, "/x", {
            method: "DELETE",
            params: { id: B.setIds[0] },
          }),
        ],
        [
          "read template",
          call(templateRoute.GET, "/x", { params: { id: B.templateIds[0] } }),
        ],
        [
          "delete template",
          call(templateRoute.DELETE, "/x", {
            method: "DELETE",
            params: { id: B.templateIds[0] },
          }),
        ],
        [
          "read routine",
          call(routineRoute.GET, "/x", { params: { id: B.routineIds[0] } }),
        ],
        [
          "delete routine",
          call(routineRoute.DELETE, "/x", {
            method: "DELETE",
            params: { id: B.routineIds[0] },
          }),
        ],
        [
          "delete meal",
          call(mealsRoute.DELETE, `/api/nutrition/meals?id=${B.mealIds[0]}`, {
            method: "DELETE",
          }),
        ],
        [
          "delete weigh-in",
          call(weightRoute.DELETE, `/api/weight?id=${B.weightIds[0]}`, {
            method: "DELETE",
          }),
        ],
      ];
      for (const [label, attempt] of attempts) {
        expect((await attempt).status, label).toBe(404);
      }
    },
    DB_TIMEOUT,
  );

  it(
    "a demo visitor can't reach the real account's records",
    async () => {
      actAs(A);
      expect(
        (
          await call(sessionRoute.GET, "/x", {
            params: { id: R.sessionIds[0] },
          })
        ).status,
      ).toBe(404);
      expect(
        (
          await call(setRoute.DELETE, "/x", {
            method: "DELETE",
            params: { id: R.setIds[0] },
          })
        ).status,
      ).toBe(404);
      expect(
        (
          await call(templateRoute.DELETE, "/x", {
            method: "DELETE",
            params: { id: R.templateIds[0] },
          })
        ).status,
      ).toBe(404);
      expect(
        (
          await call(weightRoute.DELETE, `/api/weight?id=${R.weightIds[0]}`, {
            method: "DELETE",
          })
        ).status,
      ).toBe(404);
      expect(
        (
          await call(exerciseRoute.PATCH, "/x", {
            method: "PATCH",
            params: { id: R.exerciseIds[0] },
            body: { name: "Renamed" },
          })
        ).status,
      ).toBe(404);

      // Nor link the owner's private exercise into a demo template.
      const res = await call(templatesRoute.POST, "/api/templates", {
        method: "POST",
        body: { name: "Sneaky", exercises: [{ exerciseId: R.exerciseIds[0] }] },
      });
      expect(res.status).toBe(400);
    },
    DB_TIMEOUT,
  );

  it(
    "a real account can't reach demo records",
    async () => {
      actAs(R);
      expect(
        (
          await call(sessionRoute.GET, "/x", {
            params: { id: A.sessionIds[0] },
          })
        ).status,
      ).toBe(404);
      expect(
        (
          await call(setRoute.PATCH, "/x", {
            method: "PATCH",
            params: { id: A.setIds[0] },
            body: { reps: 1 },
          })
        ).status,
      ).toBe(404);
      expect(
        (
          await call(templateRoute.DELETE, "/x", {
            method: "DELETE",
            params: { id: A.templateIds[0] },
          })
        ).status,
      ).toBe(404);
      expect(
        (
          await call(
            mealsRoute.DELETE,
            `/api/nutrition/meals?id=${A.mealIds[0]}`,
            { method: "DELETE" },
          )
        ).status,
      ).toBe(404);
    },
    DB_TIMEOUT,
  );

  it(
    "ignores a workspace/user id smuggled into the request body",
    async () => {
      actAs(A);
      const res = await call(weightRoute.POST, "/api/weight", {
        method: "POST",
        body: {
          weightKg: 70,
          loggedAt: new Date().toISOString(),
          userId: B.userId,
          workspaceId: B.userId,
        },
      });
      expect(res.status).toBe(201);
      const row = await db.weightLog.findUniqueOrThrow({
        where: { id: res.json.id },
      });
      expect(row.userId).toBe(A.userId);
    },
    DB_TIMEOUT,
  );

  it(
    "blocks share links for demo visitors but not for real accounts",
    async () => {
      actAs(A);
      const template = await call(templateShareRoute.POST, "/x", {
        method: "POST",
        params: { id: A.templateIds[0] },
      });
      expect(template.status).toBe(403);
      expect(template.json.code).toBe("DEMO_RESTRICTED");
      const routine = await call(routineShareRoute.POST, "/x", {
        method: "POST",
        params: { id: A.routineIds[0] },
      });
      expect(routine.status).toBe(403);

      actAs(R);
      const own = await call(templateShareRoute.POST, "/x", {
        method: "POST",
        params: { id: R.templateIds[0] },
      });
      expect(own.status).toBe(201); // created — real accounts are unaffected
      expect(own.json.shareCode).toBeTruthy();
    },
    DB_TIMEOUT,
  );

  it(
    "left every other tenant's data exactly as it was",
    async () => {
      expect(await snapshot("B", B.userId)).toEqual({ ...B, token: undefined });
      const { externalId: _ignored, ...rBefore } = R;
      void _ignored;
      expect(await snapshot("R", R.userId)).toEqual(rBefore);
    },
    DB_TIMEOUT,
  );
});
