import * as Sentry from "@sentry/nextjs";

// Only reached when SENTRY_DSN is set (see instrumentation.ts register()).
// Edge runtime supports error capture but not performance tracing, so this is
// intentionally minimal.
Sentry.init({
  dsn: process.env.SENTRY_DSN,
  tracesSampleRate: 0,
  debug: process.env.SENTRY_DEBUG === "true",
});
