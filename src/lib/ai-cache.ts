import { createHash } from "node:crypto";

/**
 * Short-TTL cache for validated Gemini results (AI coach + meal parsing).
 * The expensive part of an AI request is the model call (and, for the coach
 * routes, the heavy nested session query that feeds it). Caching the validated
 * `result.data` for a few minutes means identical repeated requests cost zero
 * AI spend and skip the DB work.
 *
 * Like rate limiting, the cache is OPTIONAL: without `UPSTASH_REDIS_REST_URL` /
 * `UPSTASH_REDIS_REST_TOKEN` it is a transparent no-op. `@upstash/redis` is
 * imported lazily so it never loads when the cache is not configured. Cache
 * failures fail open — a miss (or a Redis blip) must never fail a request.
 */

/** How long validated AI results stay cached. 10 minutes: short enough that
 * freshly-logged workouts surface quickly, long enough that a tap-spree on a
 * coach card costs one Gemini call, not ten. */
export const AI_CACHE_TTL_SECONDS = 600;

const AI_CACHE_PREFIX = "ai-cache";

let redisModule: typeof import("@upstash/redis") | null = null;

function isCacheConfigured(): boolean {
  return Boolean(
    process.env.UPSTASH_REDIS_REST_URL && process.env.UPSTASH_REDIS_REST_TOKEN,
  );
}

async function getRedis(): Promise<import("@upstash/redis").Redis | null> {
  if (!isCacheConfigured()) return null;
  if (!redisModule) redisModule = await import("@upstash/redis");
  return redisModule.Redis.fromEnv();
}

/**
 * Builds a namespaced cache key: `ai-cache:<route>:<user>:<query parts>`.
 * The route + user scoping keeps one user's AI results from ever being served
 * to another; the trailing parts distinguish request variants (a month, a
 * window, a meal description) within the same route.
 */
export function aiCacheKey(
  route: string,
  ...parts: Array<string | number>
): string {
  return [AI_CACHE_PREFIX, route, ...parts].join(":");
}

/** Hashes a free-form request value (e.g. a meal description) so long strings
 * do not bloat the Redis key space. */
export function aiCacheHash(value: string): string {
  return createHash("sha256").update(value).digest("hex");
}

/** Reads a previously-cached value, or `null` on miss / corruption / outage.
 *
 * Note: @upstash/redis automatically deserializes JSON strings stored via GET,
 * so we return the value directly without additional JSON.parse.
 */
export async function getAiCache<T>(key: string): Promise<T | null> {
  const redis = await getRedis();
  if (!redis) return null;
  try {
    const value = await redis.get<T>(key);
    return value ?? null;
  } catch {
    return null;
  }
}

/** Stores a value with an expiry (default `AI_CACHE_TTL_SECONDS`). */
export async function setAiCache(
  key: string,
  value: unknown,
  ttlSeconds = AI_CACHE_TTL_SECONDS,
): Promise<void> {
  const redis = await getRedis();
  if (!redis) return;
  try {
    await redis.set(key, JSON.stringify(value), { ex: ttlSeconds });
  } catch {
    // Same fail-open policy as the read path.
  }
}
