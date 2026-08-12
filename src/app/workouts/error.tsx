"use client";

import { useEffect } from "react";

// Segment-level error boundary for /workouts, which is the app's most
// state-heavy screen (workout workspace + active session panel). A render
// throw here shows a recoverable panel instead of a white screen.
export default function WorkoutsError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <main className="min-h-dvh bg-[#0a0c10] pb-28 text-white">
      <div className="mx-auto flex max-w-6xl flex-col items-center gap-4 px-4 py-24 text-center sm:px-6 lg:px-8">
        <p className="text-xs font-semibold tracking-[0.24em] text-[#eeff00] uppercase">
          Workouts error
        </p>
        <h1 className="font-heading text-3xl font-bold text-white">
          Something went wrong
        </h1>
        <p className="max-w-md text-sm text-[#94a3b8]">
          The workouts page hit an unexpected error. You can try again.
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
  );
}
