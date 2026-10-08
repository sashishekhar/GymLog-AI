import * as Sentry from "@sentry/nextjs";

/**
 * Browser-side Sentry. Next.js loads this file in the client bundle.
 *
 * It replaces sentry.client.config.ts, which Turbopack (used by `dev` and
 * `build`) never loads — and which read SENTRY_DSN, a server-only variable
 * that is always undefined in the browser. Client errors therefore were
 * never reported. The DSN is public by design (it can only SEND events), so
 * it is exposed as NEXT_PUBLIC_SENTRY_DSN. Unset → Sentry stays off.
 */
const dsn = process.env.NEXT_PUBLIC_SENTRY_DSN;

if (dsn) {
  Sentry.init({
    dsn,
    tracesSampleRate: Number(
      process.env.NEXT_PUBLIC_SENTRY_TRACES_SAMPLE_RATE ?? 0.1,
    ),
  });
}

// Lets Sentry time client-side navigations (no-op when not initialised).
export const onRouterTransitionStart = Sentry.captureRouterTransitionStart;
