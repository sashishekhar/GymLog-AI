"use client";

import { useEffect, useState } from "react";

const STORAGE_KEY = "gymlog:keep-awake";

type WakeLockSentinelLike = { release: () => Promise<void> };
type WakeLockNavigator = Navigator & {
  wakeLock?: { request: (type: "screen") => Promise<WakeLockSentinelLike> };
};

/**
 * Keeps the screen on during a workout so the phone isn't unlocked before
 * every set. Uses the Screen Wake Lock API (Chrome/Android, Safari 16.4+,
 * installed PWAs). The browser drops the lock whenever the app is hidden, so
 * it is re-requested each time the page becomes visible again. On by
 * default; the choice is remembered on the device.
 */
export function useWakeLock(active: boolean) {
  const [enabled, setEnabledState] = useState(true);
  const [supported, setSupported] = useState(false);

  useEffect(() => {
    setSupported(Boolean((navigator as WakeLockNavigator).wakeLock));
    setEnabledState(localStorage.getItem(STORAGE_KEY) !== "off");
  }, []);

  useEffect(() => {
    const wakeLock = (navigator as WakeLockNavigator).wakeLock;
    if (!active || !enabled || !wakeLock) return;

    let sentinel: WakeLockSentinelLike | null = null;
    let cancelled = false;

    const acquire = async () => {
      if (document.visibilityState !== "visible") return;
      try {
        const lock = await wakeLock.request("screen");
        if (cancelled) void lock.release();
        else sentinel = lock;
      } catch {
        // Denied (battery saver, unsupported context) — nothing to do.
      }
    };
    const onVisibility = () => {
      if (document.visibilityState === "visible") void acquire();
    };

    void acquire();
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      cancelled = true;
      document.removeEventListener("visibilitychange", onVisibility);
      void sentinel?.release();
    };
  }, [active, enabled]);

  const setEnabled = (value: boolean) => {
    setEnabledState(value);
    localStorage.setItem(STORAGE_KEY, value ? "on" : "off");
  };

  return { supported, enabled, setEnabled };
}
