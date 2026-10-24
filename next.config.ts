import type { NextConfig } from "next";
import { withSentryConfig } from "@sentry/nextjs";

const securityHeaders = [
  {
    key: "X-Frame-Options",
    value: "DENY",
  },
  {
    key: "X-Content-Type-Options",
    value: "nosniff",
  },
  {
    key: "Referrer-Policy",
    value: "strict-origin-when-cross-origin",
  },
  {
    key: "X-DNS-Prefetch-Control",
    value: "on",
  },
  {
    key: "X-XSS-Protection",
    value: "1; mode=block",
  },
  {
    key: "Permissions-Policy",
    value: "camera=(), microphone=(), geolocation=()",
  },
  {
    key: "Cross-Origin-Opener-Policy",
    value: "same-origin",
  },
];

const nextConfig: NextConfig = {
  reactStrictMode: true,
  async headers() {
    return [
      {
        // Apply security headers to all routes
        source: "/(.*)",
        headers: securityHeaders,
      },
    ];
  },
  images: {
    remotePatterns: [
      {
        protocol: "https",
        hostname: "img.clerk.com",
      },
      {
        protocol: "https",
        hostname: "images.clerk.dev",
      },
      {
        protocol: "https",
        hostname: "www.gstatic.com",
      },
      {
        // Exercise video thumbnails (the tap-to-play facade).
        protocol: "https",
        hostname: "i.ytimg.com",
      },
    ],
  },
};

// withSentryConfig wires up the instrumentation hooks (client/server/edge
// config auto-loading, source-map upload, and route-request error capture).
// Without it, only manual Sentry.* calls worked and client errors never arrived.
// org/project/authToken are read from SENTRY_ORG / SENTRY_PROJECT /
// SENTRY_AUTH_TOKEN (source-map upload needs the token; events still send
// without it, so leave authToken unset unless you want symbolication).
export default withSentryConfig(nextConfig, {
  org: process.env.SENTRY_ORG,
  project: process.env.SENTRY_PROJECT,
  // Source maps upload requires an auth token; skip if not configured so the
  // build never fails on a missing token.
  authToken: process.env.SENTRY_AUTH_TOKEN,
  silent: true,
});
