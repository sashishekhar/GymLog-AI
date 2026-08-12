import * as Sentry from "@sentry/nextjs";

// Only reached when SENTRY_DSN is set (see instrumentation.ts register()).
// Sample-rate knobs are conservative to stay within the free tier's monthly
// event allowance. Tune via env vars if needed.
Sentry.init({
  dsn: process.env.SENTRY_DSN,
  tracesSampleRate: Number(process.env.SENTRY_TRACES_SAMPLE_RATE ?? 0.1),
  replaysSessionSampleRate: Number(
    process.env.SENTRY_REPLAYS_SESSION_SAMPLE_RATE ?? 0,
  ),
  replaysOnErrorSampleRate: Number(
    process.env.SENTRY_REPLAYS_ON_ERROR_SAMPLE_RATE ?? 0.2,
  ),
  // Disable the Sentry dev-mode logging overlay in local/dev. Flip on via
  // SENTRY_DEBUG=true when validating event delivery (e.g. a smoke test).
  debug: process.env.SENTRY_DEBUG === "true",
});
