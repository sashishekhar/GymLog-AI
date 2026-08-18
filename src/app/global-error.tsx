"use client";

import { useEffect } from "react";
import * as Sentry from "@sentry/nextjs";
import "./globals.css";

// Renders in place of the ROOT layout when the root itself throws, so it must
// supply its own <html> and <body>. Next.js does NOT link the layout's
// globals.css on this error path (globalErrorStyles only collects CSS imported
// by THIS module), so globals.css is imported here directly — otherwise the
// Tailwind utility classes below would render on a bare white page.
export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    Sentry.captureException(error);
    console.error(error);
  }, [error]);

  return (
    <html lang="en">
      <body className="bg-[#0a0c10] text-white">
        <main className="min-h-dvh">
          <div className="mx-auto flex max-w-6xl flex-col items-center gap-4 px-4 py-24 text-center sm:px-6 lg:px-8">
            <p className="text-xs font-semibold tracking-[0.24em] text-[#eeff00] uppercase">
              Something went wrong
            </p>
            <h1 className="font-heading text-3xl font-bold text-white">
              An unexpected error occurred
            </h1>
            <p className="max-w-md text-sm text-[#94a3b8]">
              You can try again to reload the page.
            </p>
            <button
              type="button"
              onClick={reset}
              className="glass-button-lime inline-flex cursor-pointer items-center gap-2 px-5 py-2.5 text-sm"
            >
              Try again
            </button>
          </div>
        </main>
      </body>
    </html>
  );
}
