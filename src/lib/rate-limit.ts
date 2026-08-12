import { NextResponse } from "next/server";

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

/**
 * Checks the sliding window for the caller. Returns `null` when the request is
 * allowed (or rate limiting is not configured), or a 429 `NextResponse` when
 * the caller has exceeded the window.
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

  if (!isRateLimitConfigured()) return null;

  const identifier = (await getClerkUserId()) ?? ipFromRequest(request);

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
    if (success) return null;

    const resetAt =
      typeof reset === "number" ? reset : Date.now() + windowSeconds * 1000;
    const retryAfterSeconds = Math.max(
      1,
      Math.ceil((resetAt - Date.now()) / 1000),
    );
    return NextResponse.json(
      {
        error: "Too many requests. Please try again shortly.",
        code: "RATE_LIMITED",
      },
      { status: 429, headers: { "Retry-After": String(retryAfterSeconds) } },
    );
  } catch (error) {
    // Fail open: an Upstash outage must not take the AI routes down with it —
    // the worst case is slightly elevated spend for the duration.
    console.error("[RATE_LIMIT]", error);
    return null;
  }
}
