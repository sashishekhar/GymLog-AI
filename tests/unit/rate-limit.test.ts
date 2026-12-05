import {
  afterAll,
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";

// rate-limit.ts lazy-imports @upstash/redis, @upstash/ratelimit and
// @clerk/nextjs/server only when Upstash is configured, so by default none of
// them load in this process. For the configured-path tests we mock all three.
// vi.hoisted guarantees these mocks exist before the vi.mock factories run.
const { mockLimit, MockRatelimit, redisFromEnv, clerkAuth } = vi.hoisted(() => {
  const limit = vi.fn();
  class MockRatelimitImpl {
    constructor(_opts: unknown) {
      // Config is intentionally ignored — the mock only needs to record calls.
      void _opts;
    }
    limit = limit;
  }
  return {
    mockLimit: limit,
    MockRatelimit: Object.assign(MockRatelimitImpl, {
      slidingWindow: vi.fn(() => ({ kind: "sliding-window" })),
    }),
    redisFromEnv: vi.fn(() => ({ __fake: true })),
    // Clerk's auth() returns userId: string | null — keep the mock's type wide
    // so tests can exercise the anonymous (null) fallback.
    clerkAuth: vi.fn(async () => ({
      userId: "user_test_123" as string | null,
    })),
  };
});

vi.mock("@upstash/redis", () => ({ Redis: { fromEnv: redisFromEnv } }));
vi.mock("@upstash/ratelimit", () => ({ Ratelimit: MockRatelimit }));
vi.mock("@clerk/nextjs/server", () => ({ auth: clerkAuth }));

// The demo path validates the session via a lazy import; stub it here.
const resolveDemoToken = vi.hoisted(() => vi.fn());
vi.mock("@/lib/demo/session", () => ({ resolveDemoToken }));

import {
  consumeRateLimit,
  ipFromRequest,
  withRateLimit,
} from "@/lib/rate-limit";

describe("withRateLimit — unconfigured (no-op path)", () => {
  beforeEach(() => {
    delete process.env.UPSTASH_REDIS_REST_URL;
    delete process.env.UPSTASH_REDIS_REST_TOKEN;
    mockLimit.mockReset();
    clerkAuth.mockClear();
    redisFromEnv.mockClear();
  });

  it("returns null (allows) when Upstash is not configured", async () => {
    const res = await withRateLimit(
      new Request("http://localhost/api/ai/coach/plateaus"),
      { prefix: "ai:coach:plateaus" },
    );
    expect(res).toBeNull();
    // The no-op must not touch Clerk or Upstash at all.
    expect(clerkAuth).not.toHaveBeenCalled();
    expect(mockLimit).not.toHaveBeenCalled();
    expect(redisFromEnv).not.toHaveBeenCalled();
  });

  it("returns null when only the URL is set but the token is missing", async () => {
    process.env.UPSTASH_REDIS_REST_URL = "https://example.upstash.io";
    const res = await withRateLimit(
      new Request("http://localhost/api/ai/coach/plateaus"),
      { prefix: "ai:coach:plateaus" },
    );
    expect(res).toBeNull();
    expect(clerkAuth).not.toHaveBeenCalled();
  });

  it("returns null when only the token is set but the URL is missing", async () => {
    process.env.UPSTASH_REDIS_REST_TOKEN = "token";
    const res = await withRateLimit(
      new Request("http://localhost/api/ai/coach/plateaus"),
      { prefix: "ai:coach:plateaus" },
    );
    expect(res).toBeNull();
  });
});

describe("withRateLimit — configured", () => {
  beforeEach(() => {
    process.env.UPSTASH_REDIS_REST_URL = "https://example.upstash.io";
    process.env.UPSTASH_REDIS_REST_TOKEN = "token";
    mockLimit.mockReset();
    clerkAuth.mockClear();
    redisFromEnv.mockClear();
    clerkAuth.mockResolvedValue({ userId: "user_test_123" });
  });

  afterAll(() => {
    delete process.env.UPSTASH_REDIS_REST_URL;
    delete process.env.UPSTASH_REDIS_REST_TOKEN;
  });

  it("allows the request and keys the window on the Clerk user id", async () => {
    mockLimit.mockResolvedValueOnce({
      success: true,
      limit: 10,
      remaining: 9,
      reset: Date.now() + 60_000,
    });

    const res = await withRateLimit(
      new Request("http://localhost/api/ai/coach/plateaus"),
      { prefix: "ai:coach:plateaus" },
    );

    expect(res).toBeNull();
    // Keyed on the Clerk id, NOT a database user lookup.
    expect(mockLimit).toHaveBeenCalledWith("user_test_123");
    expect(redisFromEnv).toHaveBeenCalledTimes(1);
  });

  it("returns a 429 with Retry-After when the window is exceeded", async () => {
    mockLimit.mockResolvedValueOnce({
      success: false,
      limit: 10,
      remaining: 0,
      reset: Date.now() + 30_000,
    });

    const res = await withRateLimit(
      new Request("http://localhost/api/ai/coach/plateaus"),
      { prefix: "ai:coach:plateaus" },
    );

    expect(res).not.toBeNull();
    expect(res!.status).toBe(429);
    expect(res!.headers.get("Retry-After")).toBeTruthy();
    const body = await res!.json();
    expect(body).toMatchObject({ code: "RATE_LIMITED" });
  });

  it("falls back to the client IP when the caller is unauthenticated", async () => {
    clerkAuth.mockResolvedValue({ userId: null });
    mockLimit.mockResolvedValueOnce({
      success: true,
      limit: 10,
      remaining: 9,
      reset: Date.now() + 60_000,
    });

    const res = await withRateLimit(
      new Request("http://localhost/x", {
        headers: { "x-forwarded-for": "1.2.3.4" },
      }),
      { prefix: "ai:coach:plateaus" },
    );

    expect(res).toBeNull();
    expect(mockLimit).toHaveBeenCalledWith("1.2.3.4");
  });

  it("fails open when Upstash throws", async () => {
    mockLimit.mockRejectedValueOnce(new Error("upstash down"));

    const res = await withRateLimit(
      new Request("http://localhost/api/ai/coach/plateaus"),
      { prefix: "ai:coach:plateaus" },
    );

    expect(res).toBeNull();
  });
});

describe("consumeRateLimit — failClosed (demo session creation)", () => {
  const opts = {
    prefix: "demo:create",
    identifier: "1.2.3.4",
    limit: 5,
    windowSeconds: 900,
    failClosed: true,
  };

  beforeEach(() => {
    mockLimit.mockReset();
    vi.spyOn(console, "error").mockImplementation(() => {});
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    delete process.env.UPSTASH_REDIS_REST_URL;
    delete process.env.UPSTASH_REDIS_REST_TOKEN;
  });

  it("denies in production when Upstash is not configured", async () => {
    vi.stubEnv("NODE_ENV", "production");
    delete process.env.UPSTASH_REDIS_REST_URL;
    await expect(consumeRateLimit(opts)).resolves.toEqual({
      allowed: false,
      retryAfterSeconds: 900,
    });
  });

  it("allows in dev/test when Upstash is not configured", async () => {
    vi.stubEnv("NODE_ENV", "test");
    delete process.env.UPSTASH_REDIS_REST_URL;
    await expect(consumeRateLimit(opts)).resolves.toEqual({ allowed: true });
  });

  it("denies when Upstash throws (fail closed)", async () => {
    process.env.UPSTASH_REDIS_REST_URL = "https://example.upstash.io";
    process.env.UPSTASH_REDIS_REST_TOKEN = "token";
    mockLimit.mockRejectedValueOnce(new Error("upstash down"));
    const outcome = await consumeRateLimit(opts);
    expect(outcome.allowed).toBe(false);
  });

  it("keys the window on the given identifier", async () => {
    process.env.UPSTASH_REDIS_REST_URL = "https://example.upstash.io";
    process.env.UPSTASH_REDIS_REST_TOKEN = "token";
    mockLimit.mockResolvedValueOnce({ success: true, reset: Date.now() });
    await expect(consumeRateLimit(opts)).resolves.toEqual({ allowed: true });
    expect(mockLimit).toHaveBeenCalledWith("1.2.3.4");
  });
});

describe("withRateLimit — demo visitors", () => {
  const TOKEN = "a".repeat(43);
  const demoRequest = (cookie = `gymlog-demo=${TOKEN}`) =>
    new Request("http://localhost/api/ai/coach/plateaus", {
      headers: { cookie, "x-forwarded-for": "9.9.9.9" },
    });
  const allow = { success: true, reset: Date.now() + 1000 };
  const deny = { success: false, reset: Date.now() + 30_000 };

  beforeEach(() => {
    process.env.UPSTASH_REDIS_REST_URL = "https://example.upstash.io";
    process.env.UPSTASH_REDIS_REST_TOKEN = "token";
    vi.stubEnv("DEMO_ENABLED", "true");
    vi.stubEnv("DEMO_AI_SESSION_LIMIT", "15");
    mockLimit.mockReset();
    clerkAuth.mockResolvedValue({ userId: null });
    resolveDemoToken.mockReset();
    resolveDemoToken.mockResolvedValue({
      ok: true,
      context: { sessionId: "sess_1" },
    });
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    delete process.env.UPSTASH_REDIS_REST_URL;
    delete process.env.UPSTASH_REDIS_REST_TOKEN;
    clerkAuth.mockResolvedValue({ userId: "user_test_123" });
  });

  it("keys the route window on the demo session, not the shared IP", async () => {
    mockLimit.mockResolvedValue(allow);
    const res = await withRateLimit(demoRequest(), {
      prefix: "templates:import",
    });
    expect(res).toBeNull();
    expect(mockLimit).toHaveBeenCalledTimes(1);
    expect(mockLimit).toHaveBeenCalledWith("demo:sess_1");
  });

  it("charges AI routes to the session quota and the global daily quota", async () => {
    mockLimit.mockResolvedValue(allow);
    const res = await withRateLimit(demoRequest(), {
      prefix: "ai:coach:plateaus",
    });
    expect(res).toBeNull();
    expect(mockLimit.mock.calls.map((call) => call[0])).toEqual([
      "demo:sess_1",
      "sess_1",
      "all-demo-sessions",
    ]);
  });

  it.each([
    ["per-session", [allow, deny]],
    ["global daily", [allow, allow, deny]],
  ])("returns DEMO_AI_LIMIT when the %s AI quota is spent", async (_l, seq) => {
    for (const outcome of seq) mockLimit.mockResolvedValueOnce(outcome);
    const res = await withRateLimit(demoRequest(), {
      prefix: "ai:meals:parse",
    });
    expect(res!.status).toBe(429);
    expect((await res!.json()).code).toBe("DEMO_AI_LIMIT");
  });

  it("spends nothing for an invalid or forged demo cookie", async () => {
    resolveDemoToken.mockResolvedValue({ ok: false, reason: "unknown" });
    const res = await withRateLimit(demoRequest(), {
      prefix: "ai:coach:plateaus",
    });
    expect(res).toBeNull(); // the route's getCurrentUser() rejects it next
    expect(mockLimit).not.toHaveBeenCalled();
  });

  it("turns demo AI off in production when Upstash is missing (fail closed)", async () => {
    vi.stubEnv("NODE_ENV", "production");
    delete process.env.UPSTASH_REDIS_REST_URL;
    const res = await withRateLimit(
      demoRequest("__Host-gymlog-demo=" + TOKEN),
      {
        prefix: "ai:coach:plateaus",
      },
    );
    expect(res!.status).toBe(429);
  });

  it("uses the normal Clerk path for a signed-in account with a stray demo cookie", async () => {
    clerkAuth.mockResolvedValue({ userId: "user_real" });
    mockLimit.mockResolvedValue(allow);
    await withRateLimit(demoRequest(), { prefix: "ai:coach:plateaus" });
    expect(resolveDemoToken).not.toHaveBeenCalled();
    expect(mockLimit).toHaveBeenCalledWith("user_real");
  });
});

describe("ipFromRequest", () => {
  it("uses the first x-forwarded-for value", () => {
    const req = new Request("http://localhost/x", {
      headers: { "x-forwarded-for": "1.2.3.4, 5.6.7.8" },
    });
    expect(ipFromRequest(req)).toBe("1.2.3.4");
  });

  it("falls back to x-real-ip", () => {
    const req = new Request("http://localhost/x", {
      headers: { "x-real-ip": "9.9.9.9" },
    });
    expect(ipFromRequest(req)).toBe("9.9.9.9");
  });

  it("returns 'unknown' when no client headers are present", () => {
    expect(ipFromRequest(new Request("http://localhost/x"))).toBe("unknown");
  });
});
