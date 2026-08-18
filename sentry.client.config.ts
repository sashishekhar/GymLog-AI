import * as Sentry from "@sentry/nextjs";

// Client-side error capture — previously absent, so React render errors,
// event-handler throws, and unhandled promise rejections in the browser never
// reached Sentry (on localhost OR production). Only the server config existed.
// Reached only when SENTRY_DSN is set (see instrumentation.ts register()).
Sentry.init({
  dsn: process.env.SENTRY_DSN,
  tracesSampleRate: Number(process.env.SENTRY_TRACES_SAMPLE_RATE ?? 0.1),
  replaysSessionSampleRate: Number(
    process.env.SENTRY_REPLAYS_SESSION_SAMPLE_RATE ?? 0,
  ),
  replaysOnErrorSampleRate: Number(
    process.env.SENTRY_REPLAYS_ON_ERROR_SAMPLE_RATE ?? 0.2,
  ),
  // Disable the Sentry dev-mode logging overlay in local/dev.
  debug: process.env.SENTRY_DEBUG === "true",
});
