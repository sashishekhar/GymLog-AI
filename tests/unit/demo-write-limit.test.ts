import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const { mockLimit, ratelimitOptions } = vi.hoisted(() => ({
  mockLimit: vi.fn(),
  ratelimitOptions: [] as unknown[],
}));
vi.mock("@upstash/redis", () => ({ Redis: { fromEnv: () => ({}) } }));
vi.mock("@upstash/ratelimit", () => ({
  Ratelimit: Object.assign(
    class {
      constructor(options: unknown) {
        ratelimitOptions.push(options);
      }
      limit = mockLimit;
    },
    { slidingWindow: (n: number, w: string) => ({ n, w }) },
  ),
}));

import { demoWriteAllowed } from "@/lib/demo/write-limit";

const TOKEN = "b".repeat(43);

describe("demo write limit (middleware)", () => {
  beforeEach(() => {
    process.env.UPSTASH_REDIS_REST_URL = "https://example.upstash.io";
    process.env.UPSTASH_REDIS_REST_TOKEN = "token";
    mockLimit.mockReset();
    ratelimitOptions.length = 0;
  });
  afterEach(() => {
    delete process.env.UPSTASH_REDIS_REST_URL;
    delete process.env.UPSTASH_REDIS_REST_TOKEN;
    vi.unstubAllEnvs();
  });

  it("allows within the window and denies past it", async () => {
    mockLimit.mockResolvedValueOnce({ success: true });
    expect(await demoWriteAllowed(TOKEN)).toBe(true);
    mockLimit.mockResolvedValueOnce({ success: false });
    expect(await demoWriteAllowed(TOKEN)).toBe(false);
  });

  it("keys the window on a hash, never the raw token", async () => {
    mockLimit.mockResolvedValue({ success: true });
    await demoWriteAllowed(TOKEN);
    const key = mockLimit.mock.calls[0][0] as string;
    expect(key).toMatch(/^[0-9a-f]{32}$/);
    expect(key).not.toContain(TOKEN);
  });

  it("uses DEMO_WRITE_LIMIT_PER_MINUTE (default 60)", async () => {
    mockLimit.mockResolvedValue({ success: true });
    await demoWriteAllowed(TOKEN);
    vi.stubEnv("DEMO_WRITE_LIMIT_PER_MINUTE", "10");
    await demoWriteAllowed(TOKEN);
    expect(ratelimitOptions).toMatchObject([
      { limiter: { n: 60, w: "60 s" } },
      { limiter: { n: 10, w: "60 s" } },
    ]);
  });

  it("fails open when Upstash is missing or down", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    mockLimit.mockRejectedValueOnce(new Error("down"));
    expect(await demoWriteAllowed(TOKEN)).toBe(true);
    delete process.env.UPSTASH_REDIS_REST_URL;
    expect(await demoWriteAllowed(TOKEN)).toBe(true);
  });
});
