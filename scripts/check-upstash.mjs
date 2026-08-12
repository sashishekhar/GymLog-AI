// Connectivity + roundtrip check for Upstash Redis.
// Uses the same env vars (.env), the same client (@upstash/redis), and the
// same SET/GET-with-expiry + auto-deserialize path as src/lib/ai-cache.ts.
// Never prints secrets: the token is reported only by length.
import "dotenv/config";
import { Redis } from "@upstash/redis";

const url = process.env.UPSTASH_REDIS_REST_URL;
const token = process.env.UPSTASH_REDIS_REST_TOKEN;

console.log(`UPSTASH_REDIS_REST_URL:   ${url ? "set" : "MISSING"}`);
console.log(
  `UPSTASH_REDIS_REST_TOKEN: ${token ? `set (${token.length} chars)` : "MISSING"}`,
);

if (!url || !token) {
  console.log("\nNot configured. Add both vars to .env and run again.");
  process.exit(1);
}

const redis = Redis.fromEnv();
const key = `gymlog-check:${Date.now()}`;
const value = { probe: "ok", n: 42 };

try {
  // 1. Connectivity + auth (PING). Wrapped: not every Upstash plan exposes it.
  try {
    const pong = await redis.ping();
    console.log(`ping:        ${pong === "PONG" ? "PONG ok" : String(pong)}`);
  } catch {
    console.log(
      "ping:        (not exposed on this plan — skipping, roundtrip below is the real test)",
    );
  }

  // 2. SET with expiry, then GET. This mirrors exactly what ai-cache does.
  await redis.set(key, JSON.stringify(value), { ex: 60 });
  const got = await redis.get(key);
  const ok = JSON.stringify(got) === JSON.stringify(value);
  console.log(
    `roundtrip:   ${ok ? "ok — SET/GET with expiry works" : `MISMATCH: ${JSON.stringify(got)}`}`,
  );
  console.log(
    `get() type:  ${typeof got} (object = auto-deserialized, matches getAiCache) `,
  );
} catch (error) {
  console.log(
    `roundtrip:   FAILED — ${error instanceof Error ? error.message : String(error)}`,
  );
} finally {
  await redis.del(key).catch(() => {});
}

console.log("\nDone.");
