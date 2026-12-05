"use client";

import { useQuery } from "@tanstack/react-query";

import { api } from "@/lib/api";

export type DemoStatus =
  | { mode: "user" }
  | {
      mode: "demo";
      expiresAt: string;
      idleExpiresAt: string;
      inactivityMinutes: number;
      serverNow: string;
    }
  | { mode: "expired" | "none"; demoAvailable: boolean };

export const DEMO_STATUS_KEY = ["demo-status"] as const;

/**
 * The server's view of who this browser is (see GET /api/demo/session).
 * Polled every minute while in a demo so an expiry is noticed even on a page
 * that makes no other requests. The poll never counts as activity.
 */
export function useDemoStatus() {
  return useQuery<DemoStatus>({
    queryKey: DEMO_STATUS_KEY,
    queryFn: () => api.get<DemoStatus>("/api/demo/session"),
    staleTime: 30_000,
    retry: false,
    refetchInterval: (query) =>
      query.state.data?.mode === "demo" ? 60_000 : false,
  });
}

export function useIsDemo(): boolean {
  return useDemoStatus().data?.mode === "demo";
}
