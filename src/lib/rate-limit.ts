import { NextResponse } from "next/server";

import { demoCookieName, isWellFormedDemoToken } from "@/lib/demo/edge";

/**
 * Sliding-window rate limiting for the Gemini-backed routes (AI coach + meal
 * parsing). Keyed on the Clerk user id — the cheapest authenticated identity
 * available, since `auth()` needs no database round-trip (unlike
 * `getCurrentUser`). Runs before any of the route's own work so a rejected
 * request costs almost nothing.
 *
 * Rate limiting is OPTIONAL: when `UPSTASH_REDIS_REST_URL` / `UPSTASH_REDIS_REST_TOKEN`
 * are not set (local dev, tests), `withRateLimit` is a no-op that always
 * allows. Upstash + Clerk are imported lazily so those packages never load
 * into a process where rate limiting is not configured — vitest unit tests, in
 * particular, deliberately keep Clerk out of the module graph.
 */

/** AI coach requests: 10 per user per minute. Generous for a human tapping a
 * coach card a few times, a hard ceiling for a scraper hammering the endpoint. */
export const AI_RATE_LIMIT = 10;

/** Meal parsing: more frequent than coach calls, still bounded at 20/min. */
export const MEALS_RATE_LIMIT = 20;

const DEFAULT_WINDOW_SECONDS = 60;

type ClerkAuth = () => Promise<{ userId: string | null }>;

// Module-level lazy holders. Assigned once on first use; the same mocked module
// stays cached for the process lifetime, which is what keeps tests stable.
let clerkAuth: ClerkAuth | null = null;
let redisModule: typeof import("@upstash/redis") | null = null;
let ratelimitModule: typeof import("@upstash/ratelimit") | null = null;

export function isRateLimitConfigured(): boolean {
  return Boolean(
    process.env.UPSTASH_REDIS_REST_URL && process.env.UPSTASH_REDIS_REST_TOKEN,
  );
}

async function getClerkUserId(): Promise<string | null> {
  if (!clerkAuth) {
    clerkAuth = (await import("@clerk/nextjs/server")).auth;
  }
  try {
    const { userId } = await clerkAuth();
    return userId ?? null;
  } catch {
    // auth() outside a request context (e.g. a stray call in a non-request
    // test) — treat as anonymous and fall back to the client IP below.
    return null;
  }
}

/** Best-effort client identifier when the caller is unauthenticated. */
export function ipFromRequest(request: Request): string {
  const forwarded = request.headers.get("x-forwarded-for");
  return (
    forwarded?.split(",")[0]?.trim() ||
    request.headers.get("x-real-ip") ||
    "unknown"
  );
}

export type RateLimitOutcome =
  { allowed: true } | { allowed: false; retryAfterSeconds: number };

/**
 * Consumes one request from `identifier`'s sliding window under `prefix`.
 *
 * By default it fails OPEN (an unconfigured limiter or an Upstash outage
 * allows the request) — right for the AI routes, where an outage should cost
 * a little spend, not take features down. With `failClosed`, an Upstash error
 * denies, and so does a missing configuration in production; dev and tests
 * without Upstash still allow. Use it where unlimited access is the bigger
 * risk (demo session creation).
 */
export async function consumeRateLimit(options: {
  prefix: string;
  identifier: string;
  limit: number;
  windowSeconds: number;
  failClosed?: boolean;
}): Promise<RateLimitOutcome> {
  const { prefix, identifier, limit, windowSeconds, failClosed } = options;
  const denied = { allowed: false as const, retryAfterSeconds: windowSeconds };

  if (!isRateLimitConfigured()) {
    return failClosed && process.env.NODE_ENV === "production"
      ? denied
      : { allowed: true };
  }

  if (!redisModule) redisModule = await import("@upstash/redis");
  if (!ratelimitModule) ratelimitModule = await import("@upstash/ratelimit");

  const ratelimit = new ratelimitModule.Ratelimit({
    redis: redisModule.Redis.fromEnv(),
    limiter: ratelimitModule.Ratelimit.slidingWindow(
      limit,
      `${windowSeconds} s`,
    ),
    prefix,
  });

  try {
    const { success, reset } = await ratelimit.limit(identifier);
    if (success) return { allowed: true };

    const resetAt =
      typeof reset === "number" ? reset : Date.now() + windowSeconds * 1000;
    return {
      allowed: false,
      retryAfterSeconds: Math.max(1, Math.ceil((resetAt - Date.now()) / 1000)),
    };
  } catch (error) {
    console.error("[RATE_LIMIT]", error);
    return failClosed ? denied : { allowed: true };
  }
}

/** The 429 every limited route returns. */
export function rateLimitedResponse(retryAfterSeconds: number): NextResponse {
  return NextResponse.json(
    {
      error: "Too many requests. Please try again shortly.",
      code: "RATE_LIMITED",
    },
    { status: 429, headers: { "Retry-After": String(retryAfterSeconds) } },
  );
}

/**
 * Checks the sliding window for the caller. Returns `null` when the request is
 * allowed (or rate limiting is not configured), or a 429 `NextResponse` when
 * the caller has exceeded the window. Fails open on an Upstash outage: the
 * worst case is slightly elevated AI spend for the duration.
 *
 * @param prefix Redis key prefix — one per route, e.g. `ai:coach:plateaus`.
 * @param limit Requests allowed per window (default `AI_RATE_LIMIT`).
 * @param windowSeconds Window length (default 60).
 */
export async function withRateLimit(
  request: Request,
  options: {
    prefix: string;
    limit?: number;
    windowSeconds?: number;
  },
): Promise<NextResponse | null> {
  const {
    prefix,
    limit = AI_RATE_LIMIT,
    windowSeconds = DEFAULT_WINDOW_SECONDS,
  } = options;

  // Demo visitors (a demo cookie, no Clerk session) are limited per demo
  // session, with extra caps on AI. A signed-in account with a leftover demo
  // cookie takes the normal path, as it does in getCurrentUser.
  const demoToken = demoTokenFrom(request);
  if (demoToken && !(await getClerkUserId())) {
    return demoRateLimit(demoToken, { prefix, limit, windowSeconds });
  }

  if (!isRateLimitConfigured()) return null;

  const identifier = (await getClerkUserId()) ?? ipFromRequest(request);
  const outcome = await consumeRateLimit({
    prefix,
    identifier,
    limit,
    windowSeconds,
  });
  return outcome.allowed
    ? null
    : rateLimitedResponse(outcome.retryAfterSeconds);
}

/** The demo cookie's value, if the request carries a well-formed one. Parsed
 *  from the header so this works without Next's request scope. */
function demoTokenFrom(request: Request): string | null {
  const name = demoCookieName();
  for (const part of (request.headers.get("cookie") ?? "").split(";")) {
    const eq = part.indexOf("=");
    if (eq !== -1 && part.slice(0, eq).trim() === name) {
      const value = part.slice(eq + 1).trim();
      return isWellFormedDemoToken(value) ? value : null;
    }
  }
  return null;
}

/**
 * Limits for a demo visitor, keyed on the validated session (not the IP:
 * many recruiters share an office network). On top of the route's normal
 * window, Gemini-backed routes (prefix `ai:`) spend from two quotas:
 * - per session, for its whole lifetime (DEMO_AI_SESSION_LIMIT);
 * - across ALL demo sessions per day (DEMO_AI_DAILY_LIMIT), so demo traffic
 *   can never exhaust the owner's Gemini quota.
 * Demo limits fail CLOSED: without a working limiter in production, demo AI
 * is simply off.
 *
 * An invalid cookie spends nothing — the session is validated first (one
 * indexed lookup) and the route's getCurrentUser() then rejects it — so
 * forged cookies can't drain the shared daily quota.
 */
async function demoRateLimit(
  token: string,
  route: { prefix: string; limit: number; windowSeconds: number },
): Promise<NextResponse | null> {
  const [{ resolveDemoToken }, { getDemoConfig }] = await Promise.all([
    import("@/lib/demo/session"),
    import("@/lib/demo/config"),
  ]);
  const config = getDemoConfig();
  if (!config.enabled) return null;
  const result = await resolveDemoToken(token, { touch: false, config });
  if (!result.ok) return null;
  const { sessionId } = result.context;

  const routeWindow = await consumeRateLimit({
    prefix: route.prefix,
    identifier: `demo:${sessionId}`,
    limit: route.limit,
    windowSeconds: route.windowSeconds,
    failClosed: true,
  });
  if (!routeWindow.allowed) {
    return rateLimitedResponse(routeWindow.retryAfterSeconds);
  }

  if (!route.prefix.startsWith("ai:")) return null;

  const quotas = [
    {
      prefix: "demo:ai:session",
      identifier: sessionId,
      limit: config.aiSessionLimit,
      windowSeconds: Math.ceil(config.maxLifetimeMs / 1000),
    },
    {
      prefix: "demo:ai:day",
      identifier: "all-demo-sessions",
      limit: config.aiDailyLimit,
      windowSeconds: 86_400,
    },
  ];
  for (const quota of quotas) {
    const outcome = await consumeRateLimit({ ...quota, failClosed: true });
    if (!outcome.allowed) {
      return NextResponse.json(
        {
          error:
            "You've used the demo's AI allowance. Create a free account to keep using the AI coach.",
          code: "DEMO_AI_LIMIT",
        },
        {
          status: 429,
          headers: { "Retry-After": String(outcome.retryAfterSeconds) },
        },
      );
    }
  }
  return null;
}
