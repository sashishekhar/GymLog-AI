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

  // The browser side lives in src/instrumentation-client.ts (Next loads it
  // automatically). Server and edge configs are imported here.
  if (process.env.NEXT_RUNTIME === "edge") {
    await import("./sentry.edge.config");
  }
}

export const onRequestError = async (
  err: unknown,
  request: { path?: string; method?: string },
  // V10: context carries the route type + the error's captured status, which
  // captureRequestError needs to correctly classify the event.
  context: unknown,
) => {
  if (!process.env.SENTRY_DSN) {
    return;
  }

  // Lazy import keeps Sentry out of the module graph when disabled.
  // captureRequestError(error, request, errorContext): `request` carries the
  // path/method/headers and `errorContext` the route kind + path. The onRequestError
  // hook's 3rd arg IS the errorContext, so forward it as-is.
  const Sentry = await import("@sentry/nextjs");
  Sentry.captureRequestError(
    err,
    request as Parameters<typeof Sentry.captureRequestError>[1],
    context as Parameters<typeof Sentry.captureRequestError>[2],
  );
};
