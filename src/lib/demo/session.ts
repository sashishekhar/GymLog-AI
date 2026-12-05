import { cookies } from "next/headers";

import { db } from "@/lib/db";
import type { User } from "@/generated/prisma/client";
import { DemoExpiredError, UnauthorizedError } from "@/lib/api-helpers";
import {
  ACTIVITY_WRITE_INTERVAL_MS,
  getDemoConfig,
  type DemoConfig,
} from "@/lib/demo/config";
import { demoCookieName, isWellFormedDemoToken } from "@/lib/demo/edge";
import { generateDemoToken, hashDemoToken } from "@/lib/demo/token";
import { createDemoPrincipal } from "@/lib/demo/principal";
import { prepareDemoFoods, seedDemoWorkspace } from "@/lib/demo/seed";
import { logDemo } from "@/lib/demo/log";

/**
 * Demo session lifecycle: create, validate, keep alive, revoke.
 *
 * The rule everything here enforces: a request only reaches demo data when
 * its cookie hashes to an ACTIVE session that is inside BOTH its absolute
 * lifetime and its inactivity window, and whose user is a demo user. Every
 * other case is rejected — fail closed. Expiry is decided here, on every
 * request, so a late cleanup job can never restore access.
 */

export interface DemoContext {
  sessionId: string;
  user: User;
  /** Absolute end of the session; never moves. */
  expiresAt: Date;
  /** When the session ends if the visitor does nothing more: the earlier of
   *  `expiresAt` and last activity + inactivity timeout. */
  idleExpiresAt: Date;
}

export type DemoRejectReason =
  | "disabled"
  | "malformed"
  | "unknown"
  | "revoked"
  | "expired"
  | "inactive"
  | "not_demo_user";

export type DemoResolution =
  { ok: true; context: DemoContext } | { ok: false; reason: DemoRejectReason };

interface ResolveOptions {
  now?: Date;
  /** Count this request as activity (throttled). Status polls pass false so
   *  they can't keep an idle session alive. */
  touch?: boolean;
  config?: DemoConfig;
}

function idleDeadline(
  session: { expiresAt: Date; lastActiveAt: Date },
  config: DemoConfig,
): Date {
  const idle = session.lastActiveAt.getTime() + config.inactivityMs;
  return new Date(Math.min(session.expiresAt.getTime(), idle));
}

/** Validates a presented token. Pure of cookies/HTTP so it can be tested and
 *  reused directly; `findDemoContext` wraps it for requests. */
export async function resolveDemoToken(
  token: string,
  options: ResolveOptions = {},
): Promise<DemoResolution> {
  const now = options.now ?? new Date();
  const config = options.config ?? getDemoConfig();

  if (!isWellFormedDemoToken(token)) return { ok: false, reason: "malformed" };

  const session = await db.demoSession.findUnique({
    where: { tokenHash: hashDemoToken(token) },
    include: { user: true },
  });
  if (!session) return { ok: false, reason: "unknown" };
  if (session.status === "REVOKED" || session.revokedAt) {
    return { ok: false, reason: "revoked" };
  }
  if (session.status === "EXPIRED") return { ok: false, reason: "expired" };

  const absoluteOver = now >= session.expiresAt;
  const idleOver =
    now.getTime() >= session.lastActiveAt.getTime() + config.inactivityMs;
  if (absoluteOver || idleOver) {
    // Record it now so access stays denied and cleanup can pick it up, even
    // if the cleanup job doesn't run for a while.
    await db.demoSession.updateMany({
      where: { id: session.id, status: "ACTIVE" },
      data: { status: "EXPIRED" },
    });
    return { ok: false, reason: absoluteOver ? "expired" : "inactive" };
  }

  // A session must point at a demo user with no Clerk identity. The schema
  // makes anything else unreachable; this is the belt to that brace.
  if (!session.user || !session.user.isDemo || session.user.externalId) {
    logDemo("demo.anomaly", {
      kind: "session_user_not_demo",
      sessionId: session.id,
    });
    return { ok: false, reason: "not_demo_user" };
  }

  let lastActiveAt = session.lastActiveAt;
  if (
    options.touch &&
    now.getTime() - lastActiveAt.getTime() >= ACTIVITY_WRITE_INTERVAL_MS
  ) {
    // Only ever moves lastActiveAt forward, and never touches expiresAt —
    // activity cannot extend the absolute lifetime.
    await db.demoSession.updateMany({
      where: {
        id: session.id,
        status: "ACTIVE",
        lastActiveAt: { lt: now },
      },
      data: { lastActiveAt: now },
    });
    lastActiveAt = now;
  }

  return {
    ok: true,
    context: {
      sessionId: session.id,
      user: session.user,
      expiresAt: session.expiresAt,
      idleExpiresAt: idleDeadline(
        { expiresAt: session.expiresAt, lastActiveAt },
        config,
      ),
    },
  };
}

/**
 * Creates a session and its seeded workspace in one transaction, so a
 * failure can never leave a session without a workspace, or a half-seeded
 * one. Returns the raw token exactly once, for the cookie; only its hash is
 * stored.
 */
export async function createDemoSession(
  options: { now?: Date; config?: DemoConfig } = {},
) {
  const now = options.now ?? new Date();
  const config = options.config ?? getDemoConfig();
  const token = generateDemoToken();
  const expiresAt = new Date(now.getTime() + config.maxLifetimeMs);
  const foods = await prepareDemoFoods();

  const session = await db.$transaction(
    async (tx) => {
      const user = await createDemoPrincipal(tx);
      await seedDemoWorkspace(tx, user.id, now, foods);
      return tx.demoSession.create({
        data: {
          tokenHash: hashDemoToken(token),
          userId: user.id,
          createdAt: now,
          lastActiveAt: now,
          expiresAt,
        },
        select: { id: true, userId: true, expiresAt: true },
      });
    },
    // maxWait: Prisma's 2 s default to START a transaction is shorter than a
    // Neon compute waking from scale-to-zero — the first visitor of the day
    // would otherwise get an error instead of a demo.
    { maxWait: 10_000, timeout: 15_000 },
  );

  return { token, sessionId: session.id, userId: session.userId!, expiresAt };
}

/** Sessions that are still usable right now — for the global capacity cap. */
export function countLiveDemoSessions(now: Date, config: DemoConfig) {
  return db.demoSession.count({
    where: {
      status: "ACTIVE",
      expiresAt: { gt: now },
      lastActiveAt: { gt: new Date(now.getTime() - config.inactivityMs) },
    },
  });
}

/** "End demo": deny the session from now on. Cleanup deletes the data. */
export async function revokeDemoSession(sessionId: string, now = new Date()) {
  await db.demoSession.updateMany({
    where: { id: sessionId, status: "ACTIVE" },
    data: { status: "REVOKED", revokedAt: now },
  });
}

/* --------------------------------------------------------------------------
 * Cookie + request layer
 * ------------------------------------------------------------------------ */

export function demoCookieOptions(maxAgeSeconds: number) {
  return {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax" as const,
    path: "/",
    maxAge: maxAgeSeconds,
  };
}

type CookieStore = Awaited<ReturnType<typeof cookies>>;

async function cookieStore(): Promise<CookieStore | null> {
  try {
    return await cookies();
  } catch {
    // Outside a request scope (scripts, some tests): there is no cookie.
    return null;
  }
}

/** Expires the cookie. Set (not `delete`) so the Secure attribute is sent —
 *  browsers ignore a `__Host-` Set-Cookie without it, even to clear one. */
function clearDemoCookie(store: CookieStore) {
  try {
    store.set(demoCookieName(), "", demoCookieOptions(0));
  } catch {
    // Read-only cookie context: the stale cookie is harmless (it will be
    // rejected again) and the browser drops it at its Max-Age.
  }
}

/**
 * Sets (token) or expires (null) the demo cookie on the current response.
 * Every demo cookie write goes through the request's cookie store — never
 * `NextResponse.cookies` — so a clear and a set in the same request can't
 * produce two conflicting Set-Cookie headers.
 */
export async function writeDemoCookie(
  token: string | null,
  maxAgeSeconds = 0,
): Promise<void> {
  const store = await cookies();
  if (token === null) clearDemoCookie(store);
  else store.set(demoCookieName(), token, demoCookieOptions(maxAgeSeconds));
}

export type DemoLookup =
  | { state: "none" }
  | { state: "rejected"; reason: DemoRejectReason }
  | { state: "active"; context: DemoContext };

/**
 * The request's demo session, if it presents one. A rejected cookie is
 * cleared so the browser stops sending it.
 */
export async function findDemoContext(
  options: { touch?: boolean } = {},
): Promise<DemoLookup> {
  const store = await cookieStore();
  const token = store?.get(demoCookieName())?.value;
  if (!store || token === undefined) return { state: "none" };

  const config = getDemoConfig();
  const result: DemoResolution = config.enabled
    ? await resolveDemoToken(token, { touch: options.touch, config })
    : { ok: false, reason: "disabled" };

  if (!result.ok) {
    clearDemoCookie(store);
    logDemo("demo.session.rejected", { reason: result.reason });
    return { state: "rejected", reason: result.reason };
  }
  return { state: "active", context: result.context };
}

/**
 * The demo branch of `getCurrentUser`: the workspace user for a valid demo
 * session, `DemoExpiredError` for a presented-but-invalid one, and
 * `UnauthorizedError` when there is no demo cookie at all.
 */
export async function requireDemoUser(): Promise<User> {
  const lookup = await findDemoContext({ touch: true });
  if (lookup.state === "none") throw new UnauthorizedError();
  if (lookup.state === "rejected") throw new DemoExpiredError();
  return lookup.context.user;
}
