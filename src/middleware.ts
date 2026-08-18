import { clerkMiddleware, createRouteMatcher } from "@clerk/nextjs/server";
import { NextResponse } from "next/server";

const isPublicRoute = createRouteMatcher([
  "/",
  "/sign-in(.*)",
  "/sign-up(.*)",
  "/_next/static(.*)",
  "/favicon.ico",
  // Health check must be reachable without auth so uptime monitors and the
  // backup/restore runbook can verify the app + DB are alive.
  "/api/health",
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

  if (!isPublicRoute(request)) {
    await auth.protect();
  }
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
