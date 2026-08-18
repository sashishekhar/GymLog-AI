"use client";

import { useEffect } from "react";
import Link from "next/link";
import * as Sentry from "@sentry/nextjs";

export default function ErrorPage({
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
    <main className="min-h-dvh bg-[#0a0c10] text-white">
      <div className="mx-auto flex max-w-6xl flex-col items-center gap-4 px-4 py-24 text-center sm:px-6 lg:px-8">
        <p className="text-xs font-semibold tracking-[0.24em] text-[#eeff00] uppercase">
          Something went wrong
        </p>
        <h1 className="font-heading text-3xl font-bold text-white">
          An unexpected error occurred
        </h1>
        <p className="max-w-md text-sm text-[#94a3b8]">
          You can try again, or head back to the dashboard.
        </p>
        <div className="flex flex-wrap gap-3">
          <button
            type="button"
            onClick={reset}
            className="glass-button-lime inline-flex cursor-pointer items-center gap-2 px-5 py-2.5 text-sm"
          >
            Try again
          </button>
          <Link
            href="/dashboard"
            className="inline-flex items-center gap-2 rounded-xl border border-white/10 bg-white/5 px-5 py-2.5 text-sm font-medium text-white transition hover:bg-white/10"
          >
            Back to dashboard
          </Link>
        </div>
      </div>
    </main>
  );
}
