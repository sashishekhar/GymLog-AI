/**
 * Per-session write limit for demo visitors, applied in middleware (Edge
 * runtime — Web Crypto and Upstash's REST client only, no Node APIs).
 *
 * Caps record creation: with a 60-minute session and 60 writes a minute, one
 * demo can create at most a few thousand rows before it expires and is
 * deleted. Fails OPEN (no Upstash configured, or Upstash down): the session
 * lifetime and the global session cap still bound the damage, and a limiter
 * outage shouldn't break every demo mid-workout.
 */

const DEFAULT_WRITES_PER_MINUTE = 60;

function writesPerMinute(): number {
  const value = Number(process.env.DEMO_WRITE_LIMIT_PER_MINUTE);
  return Number.isInteger(value) && value > 0
    ? value
    : DEFAULT_WRITES_PER_MINUTE;
}

/** Keys the window on a hash of the token, never the token itself. */
async function tokenKey(token: string): Promise<string> {
  const digest = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(token),
  );
  return Array.from(new Uint8Array(digest).slice(0, 16), (byte) =>
    byte.toString(16).padStart(2, "0"),
  ).join("");
}

export async function demoWriteAllowed(token: string): Promise<boolean> {
  if (
    !process.env.UPSTASH_REDIS_REST_URL ||
    !process.env.UPSTASH_REDIS_REST_TOKEN
  ) {
    return true;
  }
  try {
    const [{ Ratelimit }, { Redis }] = await Promise.all([
      import("@upstash/ratelimit"),
      import("@upstash/redis"),
    ]);
    const limiter = new Ratelimit({
      redis: Redis.fromEnv(),
      limiter: Ratelimit.slidingWindow(writesPerMinute(), "60 s"),
      prefix: "demo:write",
    });
    const { success } = await limiter.limit(await tokenKey(token));
    return success;
  } catch (error) {
    console.error("[DEMO_WRITE_LIMIT]", (error as Error)?.name ?? "error");
    return true;
  }
}
