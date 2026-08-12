import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";

// ai-cache.ts lazy-imports @upstash/redis only when configured. Mock it so the
// configured-path tests never touch the network. vi.hoisted guarantees the
// mock exists before the vi.mock factory runs.
const { redisFromEnv } = vi.hoisted(() => ({ redisFromEnv: vi.fn() }));

vi.mock("@upstash/redis", () => ({ Redis: { fromEnv: redisFromEnv } }));

import {
  AI_CACHE_TTL_SECONDS,
  aiCacheHash,
  aiCacheKey,
  getAiCache,
  setAiCache,
} from "@/lib/ai-cache";

describe("key building", () => {
  it("namespaces keys by route and parts", () => {
    expect(aiCacheKey("coach:plateaus", "user_1")).toBe(
      "ai-cache:coach:plateaus:user_1",
    );
    expect(aiCacheKey("meal-parse", "user_1", "abc123")).toBe(
      "ai-cache:meal-parse:user_1:abc123",
    );
    expect(aiCacheKey("coach:weekly-analysis", "user_1", 7, "2026-08-04")).toBe(
      "ai-cache:coach:weekly-analysis:user_1:7:2026-08-04",
    );
  });

  it("hashes free-form values to a fixed-length hex string", () => {
    expect(aiCacheHash("2 eggs and 1 toast")).toMatch(/^[a-f0-9]{64}$/);
    expect(aiCacheHash("2 eggs and 1 toast")).toBe(
      aiCacheHash("2 eggs and 1 toast"),
    );
  });
});

describe("unconfigured (no-op path)", () => {
  beforeEach(() => {
    delete process.env.UPSTASH_REDIS_REST_URL;
    delete process.env.UPSTASH_REDIS_REST_TOKEN;
    redisFromEnv.mockReset();
  });

  it("getAiCache returns null without touching Redis", async () => {
    expect(await getAiCache("k")).toBeNull();
    expect(redisFromEnv).not.toHaveBeenCalled();
  });

  it("setAiCache resolves without touching Redis", async () => {
    await expect(setAiCache("k", { a: 1 })).resolves.toBeUndefined();
    expect(redisFromEnv).not.toHaveBeenCalled();
  });
});

describe("configured", () => {
  const mockRedis = { get: vi.fn(), set: vi.fn() };

  beforeEach(() => {
    process.env.UPSTASH_REDIS_REST_URL = "https://example.upstash.io";
    process.env.UPSTASH_REDIS_REST_TOKEN = "token";
    redisFromEnv.mockReturnValue(mockRedis as never);
    mockRedis.get.mockReset();
    mockRedis.set.mockReset();
  });

  afterAll(() => {
    delete process.env.UPSTASH_REDIS_REST_URL;
    delete process.env.UPSTASH_REDIS_REST_TOKEN;
  });

  it("returns the cached value (no additional parsing)", async () => {
    mockRedis.get.mockResolvedValueOnce({ answer: 42 });

    const value = await getAiCache<{ answer: number }>("k");

    expect(value).toEqual({ answer: 42 });
    expect(mockRedis.get).toHaveBeenCalledWith("k");
  });

  it("returns null on a miss", async () => {
    mockRedis.get.mockResolvedValueOnce(null);
    expect(await getAiCache("k")).toBeNull();
  });

  it("returns the raw value (fail open) when the stored value is corrupt JSON", async () => {
    mockRedis.get.mockResolvedValueOnce("{not json");
    const value = await getAiCache<string>("k");
    expect(value).toBe("{not json");
  });

  it("returns null (fail open) when Redis.get throws", async () => {
    mockRedis.get.mockRejectedValueOnce(new Error("down"));
    expect(await getAiCache("k")).toBeNull();
  });

  it("writes JSON with the default TTL", async () => {
    mockRedis.set.mockResolvedValueOnce("OK");

    await setAiCache("k", { a: 1 });

    expect(mockRedis.set).toHaveBeenCalledWith("k", JSON.stringify({ a: 1 }), {
      ex: AI_CACHE_TTL_SECONDS,
    });
  });

  it("honours a custom TTL", async () => {
    mockRedis.set.mockResolvedValueOnce("OK");
    await setAiCache("k", { a: 1 }, 60);
    expect(mockRedis.set).toHaveBeenCalledWith("k", JSON.stringify({ a: 1 }), {
      ex: 60,
    });
  });

  it("resolves (fail open) when Redis.set rejects", async () => {
    mockRedis.set.mockRejectedValueOnce(new Error("down"));
    await expect(setAiCache("k", { a: 1 })).resolves.toBeUndefined();
  });
});
