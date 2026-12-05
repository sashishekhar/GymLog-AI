import { z } from "zod";

/**
 * Demo-mode settings, read from the environment on every call so a changed
 * env (or a test) takes effect without a module reload. Server values are
 * authoritative — the banner's countdown is display only.
 *
 * Fails closed: an invalid value disables demo mode (and logs why) instead
 * of running with a guessed configuration.
 */

// Vercel and .env files often carry `KEY=` (empty string); treat that as unset
// so the default applies instead of coercing "" to 0.
const emptyAsUnset = (value: unknown) =>
  typeof value === "string" && value.trim() === "" ? undefined : value;

const positiveInt = (fallback: number) =>
  z.preprocess(
    emptyAsUnset,
    z.coerce.number().int().positive().default(fallback),
  );

const schema = z.object({
  DEMO_ENABLED: z.preprocess(
    emptyAsUnset,
    z.enum(["true", "false"]).default("false"),
  ),
  DEMO_MAX_LIFETIME_MINUTES: positiveInt(60),
  DEMO_INACTIVITY_MINUTES: positiveInt(20),
  DEMO_MAX_ACTIVE_SESSIONS: positiveInt(50),
  DEMO_CREATE_LIMIT: positiveInt(5),
  DEMO_CREATE_WINDOW_SECONDS: positiveInt(15 * 60),
  DEMO_AI_SESSION_LIMIT: positiveInt(15),
  DEMO_AI_DAILY_LIMIT: positiveInt(200),
});

export interface DemoConfig {
  enabled: boolean;
  /** Absolute session lifetime, fixed at creation. */
  maxLifetimeMs: number;
  /** A session idle this long is over, even before its absolute expiry. */
  inactivityMs: number;
  /** Global cap on concurrently live demo sessions. */
  maxActiveSessions: number;
  /** Session creations allowed per IP per window. */
  createLimit: number;
  createWindowSeconds: number;
  /** Gemini-backed requests one demo session may make in its lifetime. */
  aiSessionLimit: number;
  /** Gemini-backed requests ALL demo sessions together may make per day —
   *  protects the owner's Gemini quota from a flood of demo visitors. */
  aiDailyLimit: number;
}

/** `lastActiveAt` is written at most this often per session, to keep a busy
 *  visitor from turning every request into a database write. */
export const ACTIVITY_WRITE_INTERVAL_MS = 60_000;

const DEFAULTS: DemoConfig = {
  enabled: false,
  maxLifetimeMs: 60 * 60_000,
  inactivityMs: 20 * 60_000,
  maxActiveSessions: 50,
  createLimit: 5,
  createWindowSeconds: 15 * 60,
  aiSessionLimit: 15,
  aiDailyLimit: 200,
};

let warnedInvalid = false;

export function getDemoConfig(): DemoConfig {
  const parsed = schema.safeParse(process.env);
  if (!parsed.success) {
    if (!warnedInvalid) {
      warnedInvalid = true;
      console.error(
        JSON.stringify({
          event: "demo.config.invalid",
          fields: parsed.error.issues.map((issue) => issue.path.join(".")),
        }),
      );
    }
    return { ...DEFAULTS, enabled: false };
  }
  const env = parsed.data;
  return {
    enabled: env.DEMO_ENABLED === "true",
    maxLifetimeMs: env.DEMO_MAX_LIFETIME_MINUTES * 60_000,
    inactivityMs: env.DEMO_INACTIVITY_MINUTES * 60_000,
    maxActiveSessions: env.DEMO_MAX_ACTIVE_SESSIONS,
    createLimit: env.DEMO_CREATE_LIMIT,
    createWindowSeconds: env.DEMO_CREATE_WINDOW_SECONDS,
    aiSessionLimit: env.DEMO_AI_SESSION_LIMIT,
    aiDailyLimit: env.DEMO_AI_DAILY_LIMIT,
  };
}
