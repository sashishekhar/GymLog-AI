"use client";

import { useState } from "react";
import { Loader2, PlayCircle } from "lucide-react";

import { api, ApiError } from "@/lib/api";

export const DEMO_NOTICE =
  "Explore GymLog in a temporary workspace. No registration is required. Your demo data is private to this session and is automatically deleted when the session expires.";

export const DEMO_PRIVACY_NOTICE =
  "This is a temporary demo workspace. Do not enter sensitive or personal information.";

function startErrorMessage(error: unknown): string {
  if (error instanceof ApiError) {
    if (error.status === 429) {
      return "Too many demos were started from your network. Please try again in a few minutes.";
    }
    if (error.code === "DEMO_BUSY") return error.message;
    if (error.status === 404) return "The live demo isn't available right now.";
    if (error.code === "NETWORK") {
      return "Couldn't reach GymLog. Check your connection and try again.";
    }
  }
  return "Couldn't start the demo. Please try again.";
}

/**
 * "Try live demo": asks the server for a private demo workspace, then does a
 * full page load into the app — a hard navigation, so nothing cached in this
 * tab from before the demo can leak into it.
 */
export function StartDemoButton({
  className,
  label = "Try live demo",
  showNotice = false,
}: {
  className?: string;
  label?: string;
  showNotice?: boolean;
}) {
  const [starting, setStarting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function start() {
    setStarting(true);
    setError(null);
    try {
      const { redirectTo } = await api.post<{ redirectTo: string }>(
        "/api/demo/start",
      );
      window.location.assign(redirectTo);
    } catch (err) {
      if (err instanceof ApiError && err.code === "SIGNED_IN") {
        window.location.assign("/dashboard");
        return;
      }
      setError(startErrorMessage(err));
      setStarting(false);
    }
  }

  return (
    <div className="flex flex-col items-center gap-2">
      <button
        type="button"
        onClick={start}
        disabled={starting}
        className={
          className ??
          "inline-flex cursor-pointer items-center gap-2 rounded-2xl border border-[#eeff00]/40 bg-[#eeff00]/10 px-8 py-4 text-sm font-bold text-[#eeff00] transition hover:bg-[#eeff00]/20 disabled:cursor-wait disabled:opacity-70"
        }
      >
        {starting ? (
          <Loader2 className="h-4 w-4 animate-spin" />
        ) : (
          <PlayCircle className="h-4 w-4" />
        )}
        {starting ? "Preparing your demo…" : label}
      </button>
      {showNotice && (
        <p className="max-w-md text-center text-xs leading-relaxed text-[#94a3b8]">
          {DEMO_NOTICE}
        </p>
      )}
      {error && (
        <p role="alert" className="max-w-md text-center text-xs text-red-400">
          {error}
        </p>
      )}
    </div>
  );
}
