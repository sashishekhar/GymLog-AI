/**
 * Demo-mode helpers that are safe to import from middleware (Edge runtime):
 * no `node:crypto`, no database. Everything here is a cheap, pure check —
 * the authoritative session validation lives in `session.ts` and runs in the
 * route handlers.
 */

/**
 * In production the `__Host-` prefix makes the browser itself enforce
 * `Secure`, `Path=/` and no `Domain` — the cookie can't be set or shadowed by
 * a sibling subdomain. Locally (plain http) the prefix would be rejected, so
 * dev and tests use the bare name.
 */
export function demoCookieName(): string {
  return process.env.NODE_ENV === "production"
    ? "__Host-gymlog-demo"
    : "gymlog-demo";
}

/** 32 random bytes, base64url-encoded without padding = 43 characters. */
const TOKEN_PATTERN = /^[A-Za-z0-9_-]{43}$/;

/** True when the value has the exact shape of a demo token. Anything else is
 *  rejected before it ever reaches the database. */
export function isWellFormedDemoToken(value: unknown): value is string {
  return typeof value === "string" && TOKEN_PATTERN.test(value);
}

const SAFE_METHODS = new Set(["GET", "HEAD", "OPTIONS"]);

export function isMutation(method: string): boolean {
  return !SAFE_METHODS.has(method.toUpperCase());
}

/**
 * CSRF defense in depth for cookie-authenticated demo writes (the cookie is
 * already SameSite=Lax). Browsers always send `Origin` on cross-origin and
 * same-origin POST/PUT/PATCH/DELETE fetches, so a missing header on a
 * mutation is treated as a failure — fail closed.
 */
export function isSameOrigin(request: Request): boolean {
  const origin = request.headers.get("origin");
  if (!origin) return false;
  try {
    return new URL(origin).origin === new URL(request.url).origin;
  } catch {
    return false;
  }
}
