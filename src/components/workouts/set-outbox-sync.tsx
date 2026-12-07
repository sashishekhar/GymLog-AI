"use client";

import { useAuth } from "@clerk/nextjs";
import { useQueryClient } from "@tanstack/react-query";
import { useEffect } from "react";

import { useIsDemo } from "@/components/demo/use-demo-status";
import { useToast } from "@/components/ui/toast";
import { api } from "@/lib/api";
import { queryKeys } from "@/lib/query-keys";
import {
  belongsTo,
  drainOutbox,
  isRetryableSyncError,
  outboxBody,
  useOutbox,
} from "@/lib/set-outbox";

const RETRY_MS = 30_000;

/** Who the waiting sets belong to: the Clerk user, or the demo workspace
 *  (demo visitors have no Clerk account). Null while signed out. */
export function useOutboxOwner(): string | null {
  const { userId } = useAuth();
  const isDemo = useIsDemo();
  return userId ?? (isDemo ? "demo" : null);
}

/**
 * Sends sets that were logged on this phone but never reached the server —
 * the app was closed with no signal, or the server was down. Runs on every
 * signed-in page: when the app opens, when the connection comes back, and
 * every 30 s while anything is waiting. Renders nothing.
 */
export function SetOutboxSync() {
  const owner = useOutboxOwner();
  const queryClient = useQueryClient();
  const toast = useToast();
  const outbox = useOutbox();
  const waiting = !!owner && outbox.some((e) => belongsTo(e, owner));

  useEffect(() => {
    if (!owner || !waiting) return;

    const sync = async () => {
      if (!navigator.onLine) return;
      const { synced, dropped } = await drainOutbox({
        ownerId: owner,
        send: (entry) =>
          api.post(
            `/api/workouts/exercises/${entry.workoutExerciseId}/sets`,
            outboxBody(entry),
          ),
        isRetryable: isRetryableSyncError,
      });
      if (synced.length || dropped.length) {
        void queryClient.invalidateQueries({ queryKey: queryKeys.sessions });
      }
      if (dropped.length) {
        toast.error(
          dropped.length === 1
            ? "A set saved offline couldn't be added — its workout no longer exists."
            : `${dropped.length} sets saved offline couldn't be added — their workout no longer exists.`,
        );
      }
    };

    void sync();
    window.addEventListener("online", sync);
    const timer = setInterval(sync, RETRY_MS);
    return () => {
      window.removeEventListener("online", sync);
      clearInterval(timer);
    };
  }, [owner, waiting, queryClient, toast]);

  return null;
}
