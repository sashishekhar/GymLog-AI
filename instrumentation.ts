/**
 * Sentry instrumentation (Next.js App Router).
 *
 * Disabled by default: Sentry only initializes when `SENTRY_DSN` is set, so
 * local development and any environment without a DSN stay free and report
 * nothing. On the free/hobby tier one Sentry seat is allowed — that's the
 * dashboard login (you), not your app's users, so there's no per-user cap.
 *
 * `instrumentation.ts` is loaded automatically by Next; the named exports are
 * the documented hooks. `register` runs once per server process boot.
 */
export async function register() {
  if (!process.env.SENTRY_DSN) {
    return;
  }

  if (process.env.NEXT_RUNTIME === "nodejs") {
    await import("./sentry.server.config");
  }

  if (process.env.NEXT_RUNTIME === "edge") {
    await import("./sentry.edge.config");
  }
}

export const onRequestError = async (
  err: unknown,
  request: { path?: string; method?: string },
) => {
  if (!process.env.SENTRY_DSN) {
    return;
  }

  // Lazy import keeps Sentry out of the module graph when disabled.
  const Sentry = await import("@sentry/nextjs");
  Sentry.captureException(err, {
    contexts: { request: { path: request.path, method: request.method } },
  });
};
