import {
  afterAll,
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";

/**
 * Demo session lifecycle against a real Postgres: creation, token storage,
 * validation, expiry, the Clerk-vs-demo precedence, and the start / end /
 * status routes. Unlike the other integration suites, getCurrentUser is NOT
 * mocked — Clerk's auth() and Next's cookies() are, so the real identity
 * resolution runs end to end.
 */

const clerk = vi.hoisted(() => ({ userId: null as string | null }));
vi.mock("@clerk/nextjs/server", () => ({
  auth: vi.fn(async () => ({ userId: clerk.userId })),
  clerkClient: vi.fn(),
}));

// A one-cookie "browser". A Set-Cookie with maxAge 0 deletes, as a browser
// would; every write is also recorded so tests can assert cookie attributes.
const browser = vi.hoisted(() => ({
  jar: new Map<string, string>(),
  writes: [] as Array<{ name: string; value: string; options: unknown }>,
}));
vi.mock("next/headers", () => ({
  cookies: vi.fn(async () => ({
    get: (name: string) =>
      browser.jar.has(name)
        ? { name, value: browser.jar.get(name)! }
        : undefined,
    set: (name: string, value: string, options?: { maxAge?: number }) => {
      browser.writes.push({ name, value, options });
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
import { getCurrentUser } from "@/lib/auth";
import { getDemoConfig } from "@/lib/demo/config";
import { createDemoSession, resolveDemoToken } from "@/lib/demo/session";
import { generateDemoToken, hashDemoToken } from "@/lib/demo/token";
import { POST as startDemo } from "@/app/api/demo/start/route";
import { POST as endDemo } from "@/app/api/demo/end/route";
import { GET as demoStatus } from "@/app/api/demo/session/route";
import { cleanupTestUser, createTestUser, type TestUser } from "../helpers";
import { cleanupDemoSessions, demoRequest, NO_PARAMS } from "../demo-helpers";

const DB_TIMEOUT = 60_000;
const COOKIE = "gymlog-demo"; // NODE_ENV=test → no __Host- prefix
const MIN = 60_000;

const tokens: string[] = [];
const realUsers: TestUser[] = [];

async function newSession(now = new Date()) {
  const created = await createDemoSession({ now, config: getDemoConfig() });
  tokens.push(created.token);
  return created;
}

function presentCookie(token: string) {
  browser.jar.set(COOKIE, token);
}

async function errorCode(promise: Promise<unknown>) {
  try {
    await promise;
    return "resolved";
  } catch (error) {
    return (error as { code?: string }).code;
  }
}

describe.skipIf(!process.env.TEST_DATABASE_URL)("demo sessions", () => {
  beforeEach(() => {
    vi.stubEnv("DEMO_ENABLED", "true");
    clerk.userId = null;
    browser.jar.clear();
    browser.writes.length = 0;
    vi.spyOn(console, "info").mockImplementation(() => {});
  });

  afterEach(() => vi.unstubAllEnvs());

  afterAll(async () => {
    await cleanupDemoSessions({ tokens });
    for (const user of realUsers) await cleanupTestUser(user.id);
  }, DB_TIMEOUT);

  describe("creation and storage", () => {
    it(
      "creates a demo workspace user and stores only the token hash",
      async () => {
        const now = new Date();
        const { token, sessionId, expiresAt } = await newSession(now);

        const row = await db.demoSession.findUniqueOrThrow({
          where: { id: sessionId },
          include: { user: true },
        });
        expect(row.tokenHash).toBe(hashDemoToken(token));
        // The raw token appears nowhere in the stored row.
        expect(JSON.stringify(row)).not.toContain(token);
        expect(row.status).toBe("ACTIVE");
        expect(expiresAt.getTime() - now.getTime()).toBe(60 * MIN);

        expect(row.user).toMatchObject({ isDemo: true, externalId: null });
        expect(row.user!.email).toMatch(/@demo\.gymlog\.invalid$/);
      },
      DB_TIMEOUT,
    );

    it(
      "gives every session its own token and workspace",
      async () => {
        const a = await newSession();
        const b = await newSession();
        expect(a.token).not.toBe(b.token);
        expect(a.userId).not.toBe(b.userId);
      },
      DB_TIMEOUT,
    );
  });

  describe("getCurrentUser", () => {
    it(
      "resolves a valid demo cookie to that session's workspace user",
      async () => {
        const { token, userId } = await newSession();
        presentCookie(token);
        const user = await getCurrentUser();
        expect(user.id).toBe(userId);
        expect(user.isDemo).toBe(true);
      },
      DB_TIMEOUT,
    );

    it("rejects a request with no identity as plain unauthenticated", async () => {
      expect(await errorCode(getCurrentUser())).toBe("UNAUTHENTICATED");
    });

    it(
      "rejects malformed and unknown tokens, and clears the cookie",
      async () => {
        for (const bad of ["not-a-token", generateDemoToken()]) {
          presentCookie(bad);
          expect(await errorCode(getCurrentUser())).toBe("DEMO_EXPIRED");
          expect(browser.jar.has(COOKIE)).toBe(false);
        }
      },
      DB_TIMEOUT,
    );

    it(
      "rejects a revoked session",
      async () => {
        const { token, sessionId } = await newSession();
        await db.demoSession.update({
          where: { id: sessionId },
          data: { status: "REVOKED", revokedAt: new Date() },
        });
        presentCookie(token);
        expect(await errorCode(getCurrentUser())).toBe("DEMO_EXPIRED");
      },
      DB_TIMEOUT,
    );

    it(
      "rejects a demo cookie when demo mode is switched off",
      async () => {
        const { token } = await newSession();
        vi.stubEnv("DEMO_ENABLED", "false");
        presentCookie(token);
        expect(await errorCode(getCurrentUser())).toBe("DEMO_EXPIRED");
      },
      DB_TIMEOUT,
    );

    it(
      "prefers a signed-in Clerk account over a demo cookie",
      async () => {
        const real = await createTestUser();
        realUsers.push(real);
        const { token } = await newSession();
        presentCookie(token);
        clerk.userId = real.externalId;

        const user = await getCurrentUser();
        expect(user.id).toBe(real.id);
        expect(user.isDemo).toBe(false);
      },
      DB_TIMEOUT,
    );

    it(
      "refuses a session that points at a non-demo user",
      async () => {
        const real = await createTestUser();
        realUsers.push(real);
        const token = generateDemoToken();
        tokens.push(token);
        await db.demoSession.create({
          data: {
            tokenHash: hashDemoToken(token),
            userId: real.id,
            expiresAt: new Date(Date.now() + 60 * MIN),
          },
        });
        vi.spyOn(console, "error").mockImplementation(() => {});

        const result = await resolveDemoToken(token);
        expect(result).toEqual({ ok: false, reason: "not_demo_user" });
        // Unlink before cleanup so the helper never touches the real user.
        await db.demoSession.updateMany({
          where: { tokenHash: hashDemoToken(token) },
          data: { userId: null },
        });
      },
      DB_TIMEOUT,
    );
  });

  describe("expiry and activity", () => {
    it(
      "expires at the absolute lifetime and records it",
      async () => {
        const start = new Date();
        const { token, sessionId } = await newSession(start);

        const atEnd = new Date(start.getTime() + 60 * MIN);
        expect(await resolveDemoToken(token, { now: atEnd })).toEqual({
          ok: false,
          reason: "expired",
        });
        const row = await db.demoSession.findUniqueOrThrow({
          where: { id: sessionId },
        });
        expect(row.status).toBe("EXPIRED");

        // Once expired, it stays expired — even "earlier" checks fail.
        const result = await resolveDemoToken(token, { now: start });
        expect(result.ok).toBe(false);
      },
      DB_TIMEOUT,
    );

    it(
      "expires after the inactivity timeout",
      async () => {
        const start = new Date();
        const { token } = await newSession(start);
        const idle = new Date(start.getTime() + 20 * MIN);
        expect(await resolveDemoToken(token, { now: idle })).toEqual({
          ok: false,
          reason: "inactive",
        });
      },
      DB_TIMEOUT,
    );

    it(
      "records activity at most once a minute",
      async () => {
        const start = new Date();
        const { token, sessionId } = await newSession(start);
        const read = () =>
          db.demoSession.findUniqueOrThrow({ where: { id: sessionId } });

        await resolveDemoToken(token, {
          now: new Date(start.getTime() + 30_000),
          touch: true,
        });
        expect((await read()).lastActiveAt.getTime()).toBe(start.getTime());

        const later = new Date(start.getTime() + 2 * MIN);
        await resolveDemoToken(token, { now: later, touch: true });
        expect((await read()).lastActiveAt.getTime()).toBe(later.getTime());

        // A status poll (touch: false) never counts as activity.
        await resolveDemoToken(token, {
          now: new Date(start.getTime() + 5 * MIN),
          touch: false,
        });
        expect((await read()).lastActiveAt.getTime()).toBe(later.getTime());
      },
      DB_TIMEOUT,
    );

    it(
      "never extends the absolute lifetime, however active the visitor is",
      async () => {
        const start = new Date();
        const { token, sessionId, expiresAt } = await newSession(start);

        // Stay active every 10 minutes for the whole hour.
        for (let minute = 10; minute < 60; minute += 10) {
          const now = new Date(start.getTime() + minute * MIN);
          const result = await resolveDemoToken(token, { now, touch: true });
          expect(result.ok).toBe(true);
        }
        const row = await db.demoSession.findUniqueOrThrow({
          where: { id: sessionId },
        });
        expect(row.expiresAt.getTime()).toBe(expiresAt.getTime());

        // Active one minute ago, but the hour is up.
        const result = await resolveDemoToken(token, {
          now: expiresAt,
          touch: true,
        });
        expect(result).toEqual({ ok: false, reason: "expired" });
      },
      DB_TIMEOUT,
    );
  });

  describe("POST /api/demo/start", () => {
    const start = (origin?: string | null) =>
      startDemo(
        demoRequest("/api/demo/start", { method: "POST", origin }),
        NO_PARAMS,
      );

    it(
      "creates a session and sets a locked-down cookie, never returning the token",
      async () => {
        const res = await start();
        expect(res.status).toBe(201);

        const token = browser.jar.get(COOKIE)!;
        tokens.push(token);
        expect(token).toMatch(/^[A-Za-z0-9_-]{43}$/);
        expect(browser.writes.at(-1)!.options).toEqual({
          httpOnly: true,
          secure: false, // true in production (see demo-core unit test)
          sameSite: "lax",
          path: "/",
          maxAge: 3600,
        });

        const body = await res.json();
        expect(body.redirectTo).toBe("/dashboard");
        expect(JSON.stringify(body)).not.toContain(token);

        // Nothing logged carries the token or its hash, and the URL it sends
        // the visitor to carries no secret.
        const logged = JSON.stringify(vi.mocked(console.info).mock.calls);
        expect(logged).toContain("demo.session.created");
        expect(logged).not.toContain(token);
        expect(logged).not.toContain(hashDemoToken(token));
        expect(body.redirectTo).not.toContain("?");

        const user = await getCurrentUser();
        expect(user.isDemo).toBe(true);
      },
      DB_TIMEOUT,
    );

    it(
      "reuses the visitor's live session instead of creating another",
      async () => {
        const created = await (await start()).json();
        const first = browser.jar.get(COOKIE)!;
        tokens.push(first);
        const writes = browser.writes.length;

        // 200 (not 201), no new cookie written, same session deadline.
        // (No global row count: other suites create sessions in parallel.)
        const res = await start();
        expect(res.status).toBe(200);
        expect(browser.writes.length).toBe(writes);
        expect(browser.jar.get(COOKIE)).toBe(first);
        expect((await res.json()).expiresAt).toBe(created.expiresAt);
      },
      DB_TIMEOUT,
    );

    it("rejects cross-origin and origin-less requests", async () => {
      expect((await start("https://evil.example")).status).toBe(403);
      expect((await start(null)).status).toBe(403);
      expect(browser.jar.has(COOKIE)).toBe(false);
    });

    it("refuses a signed-in account", async () => {
      clerk.userId = "clerk_someone";
      const res = await start();
      expect(res.status).toBe(409);
      expect((await res.json()).code).toBe("SIGNED_IN");
    });

    it("is unavailable when demo mode is off", async () => {
      vi.stubEnv("DEMO_ENABLED", "false");
      expect((await start()).status).toBe(404);
    });

    it(
      "refuses new sessions at the global capacity cap",
      async () => {
        await newSession(); // guarantees at least one live session
        vi.stubEnv("DEMO_MAX_ACTIVE_SESSIONS", "1");
        const res = await start();
        expect(res.status).toBe(503);
        expect((await res.json()).code).toBe("DEMO_BUSY");
        expect(browser.jar.has(COOKIE)).toBe(false);
      },
      DB_TIMEOUT,
    );
  });

  describe("POST /api/demo/end", () => {
    const end = (origin?: string | null) =>
      endDemo(
        demoRequest("/api/demo/end", { method: "POST", origin }),
        NO_PARAMS,
      );

    it(
      "revokes the session at once and clears the cookie",
      async () => {
        const { token, sessionId } = await newSession();
        presentCookie(token);

        const res = await end();
        expect(res.status).toBe(200);
        expect(browser.jar.has(COOKIE)).toBe(false);
        const row = await db.demoSession.findUniqueOrThrow({
          where: { id: sessionId },
        });
        expect(row.status).toBe("REVOKED");
        expect(row.revokedAt).not.toBeNull();

        // A copy of the old cookie no longer works.
        presentCookie(token);
        expect(await errorCode(getCurrentUser())).toBe("DEMO_EXPIRED");
      },
      DB_TIMEOUT,
    );

    it("is idempotent without a session", async () => {
      expect((await end()).status).toBe(200);
      expect((await end()).status).toBe(200);
    });

    it(
      "rejects a cross-origin request and leaves the session alive",
      async () => {
        const { token } = await newSession();
        presentCookie(token);
        expect((await end("https://evil.example")).status).toBe(403);
        expect((await getCurrentUser()).isDemo).toBe(true);
      },
      DB_TIMEOUT,
    );
  });

  describe("GET /api/demo/session", () => {
    const status = async () =>
      (await demoStatus(demoRequest("/api/demo/session"), NO_PARAMS)).json();

    it(
      "reports demo deadlines without counting as activity",
      async () => {
        const start = new Date(Date.now() - 2 * MIN);
        const { token, sessionId, expiresAt } = await newSession(start);
        presentCookie(token);

        const body = await status();
        expect(body.mode).toBe("demo");
        expect(body.expiresAt).toBe(expiresAt.toISOString());
        expect(body.inactivityMinutes).toBe(20);
        const row = await db.demoSession.findUniqueOrThrow({
          where: { id: sessionId },
        });
        expect(row.lastActiveAt.getTime()).toBe(start.getTime());
      },
      DB_TIMEOUT,
    );

    it(
      "reports none, expired, and user",
      async () => {
        expect((await status()).mode).toBe("none");

        presentCookie(generateDemoToken());
        expect((await status()).mode).toBe("expired");

        clerk.userId = "clerk_someone";
        expect((await status()).mode).toBe("user");
      },
      DB_TIMEOUT,
    );
  });
});
