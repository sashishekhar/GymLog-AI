import { afterEach, describe, expect, it, vi } from "vitest";

// session.ts imports the Prisma client, which throws at load without a
// DATABASE_URL. These tests only use its pure cookie helper.
vi.mock("@/lib/db", () => ({ db: {} }));

import { generateDemoToken, hashDemoToken } from "@/lib/demo/token";
import {
  demoCookieName,
  isMutation,
  isSameOrigin,
  isWellFormedDemoToken,
} from "@/lib/demo/edge";
import { getDemoConfig } from "@/lib/demo/config";
import { demoCookieOptions } from "@/lib/demo/session";

afterEach(() => vi.unstubAllEnvs());

describe("demo tokens", () => {
  it("are 43-char base64url strings (32 random bytes)", () => {
    const token = generateDemoToken();
    expect(token).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(isWellFormedDemoToken(token)).toBe(true);
  });

  it("do not repeat", () => {
    const tokens = new Set(Array.from({ length: 2000 }, generateDemoToken));
    expect(tokens.size).toBe(2000);
  });

  it("hash to a stable SHA-256 hex digest that is not the token", () => {
    const token = generateDemoToken();
    const hash = hashDemoToken(token);
    expect(hash).toMatch(/^[0-9a-f]{64}$/);
    expect(hashDemoToken(token)).toBe(hash);
    expect(hash).not.toContain(token);
    expect(hashDemoToken(generateDemoToken())).not.toBe(hash);
  });

  it.each([
    ["empty", ""],
    ["too short", "abc"],
    ["one char short", "a".repeat(42)],
    ["one char long", "a".repeat(44)],
    ["non-base64url char", "a".repeat(42) + "="],
    ["path traversal", "../".repeat(14) + "a"],
    ["not a string", 12345],
    ["undefined", undefined],
  ])("rejects a malformed token: %s", (_label, value) => {
    expect(isWellFormedDemoToken(value)).toBe(false);
  });
});

describe("demo config", () => {
  it("is disabled with the documented defaults when nothing is set", () => {
    vi.stubEnv("DEMO_ENABLED", "");
    vi.stubEnv("DEMO_MAX_LIFETIME_MINUTES", "");
    expect(getDemoConfig()).toEqual({
      enabled: false,
      maxLifetimeMs: 60 * 60_000,
      inactivityMs: 20 * 60_000,
      maxActiveSessions: 50,
      createLimit: 5,
      createWindowSeconds: 900,
      aiSessionLimit: 15,
      aiDailyLimit: 200,
    });
  });

  it("reads overrides", () => {
    vi.stubEnv("DEMO_ENABLED", "true");
    vi.stubEnv("DEMO_MAX_LIFETIME_MINUTES", "30");
    vi.stubEnv("DEMO_INACTIVITY_MINUTES", "10");
    vi.stubEnv("DEMO_MAX_ACTIVE_SESSIONS", "7");
    const config = getDemoConfig();
    expect(config.enabled).toBe(true);
    expect(config.maxLifetimeMs).toBe(30 * 60_000);
    expect(config.inactivityMs).toBe(10 * 60_000);
    expect(config.maxActiveSessions).toBe(7);
  });

  it.each([
    ["DEMO_ENABLED", "yes"],
    ["DEMO_MAX_LIFETIME_MINUTES", "0"],
    ["DEMO_INACTIVITY_MINUTES", "-5"],
    ["DEMO_MAX_ACTIVE_SESSIONS", "lots"],
  ])("fails closed (disabled) on an invalid %s", (key, value) => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    vi.stubEnv("DEMO_ENABLED", "true");
    vi.stubEnv(key, value);
    expect(getDemoConfig().enabled).toBe(false);
  });
});

describe("demo cookie", () => {
  it("uses the __Host- prefix and Secure in production", () => {
    vi.stubEnv("NODE_ENV", "production");
    expect(demoCookieName()).toBe("__Host-gymlog-demo");
    expect(demoCookieOptions(3600)).toEqual({
      httpOnly: true,
      secure: true,
      sameSite: "lax",
      path: "/",
      maxAge: 3600,
    });
  });

  it("drops the prefix and Secure outside production (plain-http dev)", () => {
    vi.stubEnv("NODE_ENV", "development");
    expect(demoCookieName()).toBe("gymlog-demo");
    expect(demoCookieOptions(60)).toMatchObject({
      httpOnly: true,
      secure: false,
      sameSite: "lax",
      path: "/",
    });
  });
});

describe("origin checks", () => {
  const req = (origin?: string) =>
    new Request("https://gymlog.example/api/demo/reset", {
      method: "POST",
      headers: origin ? { origin } : {},
    });

  it("accepts the app's own origin", () => {
    expect(isSameOrigin(req("https://gymlog.example"))).toBe(true);
  });

  it.each([
    ["another site", "https://evil.example"],
    ["a sibling subdomain", "https://x.gymlog.example"],
    ["http downgrade", "http://gymlog.example"],
    ["a different port", "https://gymlog.example:8443"],
    ["garbage", "not a url"],
    ["the literal null origin", "null"],
  ])("rejects %s", (_label, origin) => {
    expect(isSameOrigin(req(origin))).toBe(false);
  });

  it("rejects a missing Origin header (fail closed)", () => {
    expect(isSameOrigin(req())).toBe(false);
  });

  it("treats only GET/HEAD/OPTIONS as non-mutating", () => {
    for (const m of ["GET", "head", "OPTIONS"])
      expect(isMutation(m)).toBe(false);
    for (const m of ["POST", "PUT", "PATCH", "DELETE"]) {
      expect(isMutation(m)).toBe(true);
    }
  });
});
