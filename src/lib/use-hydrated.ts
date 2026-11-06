import { useSyncExternalStore } from "react";

const subscribe = () => () => {};

/**
 * false on the server and during hydration, true once running in the
 * browser. Gate anything that reads the clock or the user's timezone
 * ("today", "now"): the server (UTC on Vercel) and an Indian browser
 * disagree, and React then throws away the server HTML.
 */
export function useHydrated(): boolean {
  return useSyncExternalStore(
    subscribe,
    () => true,
    () => false,
  );
}
