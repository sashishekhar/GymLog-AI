"use client";

import { useEffect } from "react";

export function SwRegister() {
  useEffect(() => {
    if (!("serviceWorker" in navigator)) return;

    if (process.env.NODE_ENV !== "production") {
      // Dev chunk names are NOT content-hashed, so the worker's cache-first
      // rule for /_next/static pinned old code: edits never showed up, even
      // after restarting the dev server. Remove any worker (and its cache)
      // that an earlier dev session installed.
      void navigator.serviceWorker
        .getRegistrations()
        .then((registrations) => registrations.forEach((r) => r.unregister()));
      if ("caches" in window) {
        void caches
          .keys()
          .then((keys) =>
            keys
              .filter((key) => key.startsWith("gymlog-"))
              .forEach((key) => caches.delete(key)),
          );
      }
      return;
    }

    navigator.serviceWorker.register("/sw.js");
  }, []);

  return null;
}
