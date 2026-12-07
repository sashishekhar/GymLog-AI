import { readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

/**
 * Every API route must resolve its caller through getCurrentUser() — the one
 * place that decides between a real account, a demo session, or nobody. A
 * new route that queries the database some other way could bypass tenant
 * isolation, so this test fails until it is either wired through
 * getCurrentUser() or consciously added to the allowlist below.
 */
const ALLOWLIST: Record<string, string> = {
  "health/route.ts": "public liveness probe, reads no user data",
  "demo/start/route.ts":
    "creates a demo session (origin-checked, rate-limited)",
  "demo/session/route.ts": "reports the caller's own session status",
  "demo/end/route.ts": "revokes the caller's own session",
  "demo/reset/route.ts":
    "validates the caller's own session via findDemoContext",
  "demo/cleanup/route.ts": "cron-only, CRON_SECRET-authenticated",
  "webhooks/clerk/route.ts":
    "Svix-signed Clerk webhook; acts only on the user id in the verified event",
};

const API_DIR = path.join(process.cwd(), "src", "app", "api");

function routeFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((entry) => {
    const full = path.join(dir, entry);
    if (statSync(full).isDirectory()) return routeFiles(full);
    return entry === "route.ts" ? [full] : [];
  });
}

const routes = routeFiles(API_DIR).map((file) => ({
  key: path.relative(API_DIR, file).split(path.sep).join("/"),
  source: readFileSync(file, "utf8"),
}));

describe("API route inventory", () => {
  it("finds the routes", () => {
    expect(routes.length).toBeGreaterThan(50);
  });

  it.each(routes.map((r) => [r.key, r] as const))(
    "%s resolves its caller via getCurrentUser() or is allowlisted",
    (key, route) => {
      if (key in ALLOWLIST) return;
      expect(route.source).toMatch(/await getCurrentUser\(\)/);
    },
  );

  it("has no stale allowlist entries", () => {
    const keys = new Set(routes.map((r) => r.key));
    for (const entry of Object.keys(ALLOWLIST)) expect(keys).toContain(entry);
  });

  it("demo routes never take a session or workspace id from the request", () => {
    for (const route of routes.filter((r) => r.key.startsWith("demo/"))) {
      expect(route.source, route.key).not.toMatch(
        /searchParams|request\.json\(\)|params\b/,
      );
    }
  });
});
