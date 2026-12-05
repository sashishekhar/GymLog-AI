"use client";

import { useEffect, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { FlaskConical, Loader2, LogOut, RotateCcw } from "lucide-react";

import { api, getApiErrorMessage } from "@/lib/api";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { useToast } from "@/components/ui/toast";
import { DEMO_PRIVACY_NOTICE } from "@/components/demo/start-demo-button";
import { useDemoStatus } from "@/components/demo/use-demo-status";

const ENDED_PATH = "/demo/ended";

/** Leaves the demo with a full page load so no demo data stays cached in
 *  this tab's memory. */
function leave(path: string) {
  window.location.assign(path);
}

/**
 * The "Demo mode" strip shown on every app page during a demo: time left,
 * Reset and End. The countdown is display only — the server enforces expiry,
 * and this component just follows it (via the status poll) to the
 * "demo ended" page.
 */
export function DemoBanner() {
  const { data: status } = useDemoStatus();
  const queryClient = useQueryClient();
  const toast = useToast();
  const [now, setNow] = useState(() => Date.now());
  const [confirmReset, setConfirmReset] = useState(false);
  const [busy, setBusy] = useState<"reset" | "end" | null>(null);

  const inDemo = status?.mode === "demo";

  useEffect(() => {
    if (!inDemo) return;
    const timer = window.setInterval(() => setNow(Date.now()), 15_000);
    return () => window.clearInterval(timer);
  }, [inDemo]);

  // The server says this browser's demo is over.
  useEffect(() => {
    if (status?.mode === "expired") leave(ENDED_PATH);
  }, [status?.mode]);

  // Correct for a wrong device clock using the server's time at fetch.
  const skew =
    status?.mode === "demo" ? Date.parse(status.serverNow) - Date.now() : 0;
  const msLeft =
    status?.mode === "demo" ? Date.parse(status.expiresAt) - (now + skew) : 0;
  const minutesLeft = Math.max(0, Math.ceil(msLeft / 60_000));

  useEffect(() => {
    if (inDemo && msLeft <= 0) leave(ENDED_PATH);
  }, [inDemo, msLeft]);

  if (!inDemo) return null;

  async function reset() {
    setBusy("reset");
    try {
      await api.post("/api/demo/reset");
      queryClient.clear();
      leave("/dashboard");
    } catch (error) {
      toast.error(getApiErrorMessage(error, "Couldn't reset the demo."));
      setBusy(null);
    }
  }

  async function end() {
    setBusy("end");
    try {
      await api.post("/api/demo/end");
    } finally {
      // Leave even if the request failed: the session expires on its own.
      queryClient.clear();
      leave("/");
    }
  }

  return (
    <>
      <div
        role="status"
        className="sticky top-0 z-40 border-b border-[#eeff00]/20 bg-[#0a0c10]/90 backdrop-blur-md"
      >
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-x-4 gap-y-1 px-4 py-2 text-xs sm:px-6 lg:px-8">
          <p className="flex items-center gap-2 text-white">
            <FlaskConical className="h-3.5 w-3.5 text-[#eeff00]" />
            <span className="font-semibold text-[#eeff00]">Demo mode</span>
            <span className="text-[#94a3b8]">
              · {minutesLeft} min left
              <span className="hidden md:inline"> · {DEMO_PRIVACY_NOTICE}</span>
            </span>
          </p>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setConfirmReset(true)}
              disabled={busy !== null}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-white/10 bg-white/5 px-2.5 py-1 font-medium text-white transition hover:bg-white/10 disabled:opacity-60"
            >
              {busy === "reset" ? (
                <Loader2 className="h-3 w-3 animate-spin" />
              ) : (
                <RotateCcw className="h-3 w-3" />
              )}
              Reset demo
            </button>
            <button
              type="button"
              onClick={end}
              disabled={busy !== null}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-white/10 bg-white/5 px-2.5 py-1 font-medium text-white transition hover:bg-white/10 disabled:opacity-60"
            >
              {busy === "end" ? (
                <Loader2 className="h-3 w-3 animate-spin" />
              ) : (
                <LogOut className="h-3 w-3" />
              )}
              End demo
            </button>
          </div>
        </div>
      </div>
      <ConfirmDialog
        open={confirmReset}
        onOpenChange={setConfirmReset}
        title="Reset the demo?"
        description="Everything you changed is deleted and the sample workouts, meals and progress come back. Your remaining demo time doesn't change."
        confirmLabel="Reset demo"
        destructive
        onConfirm={() => {
          setConfirmReset(false);
          void reset();
        }}
      />
    </>
  );
}
