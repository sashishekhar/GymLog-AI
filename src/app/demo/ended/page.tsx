import Link from "next/link";
import { Hourglass } from "lucide-react";

import { StartDemoButton } from "@/components/demo/start-demo-button";

export const metadata = { title: "Demo ended · GymLog AI" };

/**
 * Where a visitor lands when their demo expires (or its cookie is no longer
 * valid). Deliberately generic: no session details, no error internals.
 */
export default function DemoEndedPage() {
  return (
    <main className="flex min-h-dvh items-center justify-center bg-[#0a0c10] px-4 text-white">
      <div className="flex max-w-md flex-col items-center gap-6 text-center">
        <div className="flex size-14 items-center justify-center rounded-2xl border border-white/10 bg-white/5">
          <Hourglass className="h-6 w-6 text-[#eeff00]" />
        </div>
        <div className="space-y-3">
          <h1 className="font-heading text-3xl font-bold tracking-tight">
            Your demo has ended
          </h1>
          <p className="text-sm leading-relaxed text-[#94a3b8]">
            Demo sessions close after an hour, or sooner when left idle. Access
            to that workspace has been turned off, and its data is deleted
            automatically by our cleanup job.
          </p>
        </div>
        <StartDemoButton label="Start a fresh demo" />
        <p className="text-sm text-[#94a3b8]">
          Liked it?{" "}
          <Link
            href="/sign-up"
            className="font-semibold text-[#eeff00] hover:underline"
          >
            Create a free account
          </Link>{" "}
          to keep your own training history.
        </p>
      </div>
    </main>
  );
}
