import { clerkMiddleware, createRouteMatcher } from "@clerk/nextjs/server";
import { NextResponse } from "next/server";

import {
  demoCookieName,
  isMutation,
  isSameOrigin,
  isWellFormedDemoToken,
} from "@/lib/demo/edge";
import { demoWriteAllowed } from "@/lib/demo/write-limit";

const isPublicRoute = createRouteMatcher([
  "/",
  "/sign-in(.*)",
  "/sign-up(.*)",
  "/_next/static(.*)",
  "/favicon.ico",
  // Health check must be reachable without auth so uptime monitors and the
  // backup/restore runbook can verify the app + DB are alive.
  "/api/health",
  // Demo entry points. Each does its own checks: start is origin-checked and
  // rate-limited, session reports status only, cleanup requires CRON_SECRET.
  "/demo/ended",
  "/api/demo/start",
  "/api/demo/session",
  "/api/demo/cleanup",
  // Clerk → us. No session; the route verifies the Svix signature itself.
  "/api/webhooks/clerk",
]);

export default clerkMiddleware(async (auth, request) => {
  // Signed-in users shouldn't land on the public landing page after auth.
  // Redirect them to the dashboard regardless of Clerk's redirect env vars.
  if (request.nextUrl.pathname === "/") {
    const { userId } = await auth();
    if (userId) {
      return NextResponse.redirect(new URL("/dashboard", request.url));
    }
    return;
  }

  if (isPublicRoute(request)) return;

  // Demo visitors have no Clerk session. Middleware runs on the Edge and
  // can't reach the database, so it only checks the cookie's shape and lets
  // the request through; getCurrentUser() validates the session on every
  // API call and fails closed. Pages are data-less client shells, so a
  // forged cookie gets an empty shell whose API calls all return 401.
  // Clerk users take the normal path even if a demo cookie is present.
  const demoToken = request.cookies.get(demoCookieName())?.value;
  if (isWellFormedDemoToken(demoToken)) {
    const { userId } = await auth();
    if (!userId) {
      if (isMutation(request.method)) {
        if (!isSameOrigin(request)) {
          return NextResponse.json(
            { error: "Cross-origin request blocked", code: "BAD_ORIGIN" },
            { status: 403 },
          );
        }
        // Cap record creation. The demo's own controls (/api/demo/*: reset
        // has its own limit, "End demo" must always work) are exempt.
        if (
          !request.nextUrl.pathname.startsWith("/api/demo/") &&
          !(await demoWriteAllowed(demoToken))
        ) {
          return NextResponse.json(
            {
              error:
                "You're going a little fast for the demo. Try again in a moment.",
              code: "RATE_LIMITED",
            },
            { status: 429, headers: { "Retry-After": "60" } },
          );
        }
      }
      return;
    }
  }

  await auth.protect();
});

export const config = {
  matcher: [
    // Skip Next.js internals and all static assets (incl. sw.js and the PWA
    // manifest) so they are served without Clerk auth in the way. API routes
    // are matched separately below and always run through auth.
    "/((?!_next|[^?]*\\.(?:css|js(?!on)|jpe?g|webp|png|gif|svg|ico|webmanifest|txt|xml)).*)",
    "/api/(.*)",
  ],
};
