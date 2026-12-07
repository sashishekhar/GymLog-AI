"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { ActiveWorkoutSession } from "@/components/workouts/active-workout-session";
import { Skeleton } from "@/components/ui/skeleton";
import { EmptyState } from "@/components/ui/empty-state";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { useToast } from "@/components/ui/toast";
import { api, getApiErrorMessage } from "@/lib/api";
import { clearOutboxForSession } from "@/lib/set-outbox";
import { queryKeys } from "@/lib/query-keys";
import { tzOffset } from "@/lib/utils";

type WorkoutSet = {
  id: string;
  order: number;
  weightKg: number | null;
  reps: number | null;
  notes: string | null;
};

type WorkoutExercise = {
  id: string;
  order: number;
  notes: string | null;
  targetSets: number | null;
  exercise: {
    id: string;
    name: string;
  };
  sets: WorkoutSet[];
};

type ActiveSession = {
  id: string;
  name: string;
  status: string;
  notes: string | null;
  workoutExercises: WorkoutExercise[];
};

/**
 * The active workout lives on its own page (not an inline card on /workouts)
 * so it gets the whole screen while logging sets. The session is identified
 * server-side — the most recent IN_PROGRESS/PAUSED session — so a refresh or a
 * navigation away and back re-enters the same live session. Finish and discard
 * both redirect back to /workouts: the session is no longer active, so there is
 * nothing to keep this page mounted for.
 */
export default function ActiveWorkoutPage() {
  const queryClient = useQueryClient();
  const router = useRouter();
  const toast = useToast();
  // Discard permanently deletes the session (and cascades its exercises and
  // sets), so it goes through a confirm dialog like template deletion does.
  const [confirmDiscardOpen, setConfirmDiscardOpen] = useState(false);

  const {
    data: activeSession,
    isLoading,
    isFetching,
    isError,
  } = useQuery<ActiveSession | null>({
    queryKey: queryKeys.activeSession,
    queryFn: () =>
      api.get<ActiveSession | null>("/api/workouts/sessions/active"),
    // Always re-check on entry: a cached `null` (left by a prior finish/discard
    // refetch) must not masquerade as "no active workout" for the 60s default
    // staleness window if a new session was started in the meantime.
    refetchOnMount: "always",
  });

  const { data: availableExercises = [] } = useQuery<
    Array<{ id: string; name: string }>
  >({
    queryKey: queryKeys.exercises,
    queryFn: () =>
      api.get<Array<{ id: string; name: string }>>("/api/exercises"),
  });

  const discardMutation = useMutation({
    mutationFn: (sessionId: string) =>
      api.del(`/api/workouts/sessions/${sessionId}`),
    onSuccess: (_data, sessionId) => {
      // Its unsynced sets have nowhere to go now.
      clearOutboxForSession(sessionId);
      toast.success("Workout discarded.");
      // Nothing is active any more — say so immediately, so the next visit
      // never flashes the discarded workout while re-checking.
      queryClient.setQueryData(queryKeys.activeSession, null);
      queryClient.invalidateQueries({ queryKey: queryKeys.activeSession });
      queryClient.invalidateQueries({ queryKey: queryKeys.sessions });
      queryClient.invalidateQueries({ queryKey: queryKeys.analytics.all });
      queryClient.invalidateQueries({ queryKey: queryKeys.routineToday });
      // The session no longer exists — go home. REPLACE, not push: this page
      // is now a dead end, so Browser Back must not return to it.
      router.replace("/dashboard");
    },
    onError: (error) =>
      toast.error(getApiErrorMessage(error, "Could not discard the workout.")),
  });

  // The dashboard deep-links straight here as `/workouts/active?start=<id>`,
  // so this page owns starting (or resuming) the session — no more bouncing
  // through the /workouts templates page and a second "Resume" tap.
  const startSession = useMutation({
    mutationFn: (payload: { templateId?: string; name?: string }) =>
      api.post<ActiveSession>(
        `/api/workouts/sessions?tz=${tzOffset()}`,
        payload,
      ),
    onSuccess: (session) => {
      // Seed + refetch so the query below renders the just-created session.
      queryClient.setQueryData<ActiveSession | null>(
        queryKeys.activeSession,
        session,
      );
      queryClient.invalidateQueries({ queryKey: queryKeys.activeSession });
      queryClient.invalidateQueries({ queryKey: queryKeys.sessions });
      toast.success(`Started ${session.name}.`);
    },
    onError: (error) =>
      toast.error(getApiErrorMessage(error, "Could not start the workout.")),
    onSettled: () => setStartingFromLink(false),
  });

  // Finish invalidates the coarse aggregates the history timeline + dashboard
  // streak read, plus this page's own active-session key so the cache doesn't
  // keep a COMPLETED session under ["sessions","active"]. routineToday is
  // invalidated too so the dashboard's "Today's Workout" card flips to "Done"
  // once the session is completed.
  const refreshAll = async () => {
    // Same as discard: the finished workout must not linger as "active".
    queryClient.setQueryData(queryKeys.activeSession, null);
    queryClient.invalidateQueries({ queryKey: queryKeys.activeSession });
    queryClient.invalidateQueries({ queryKey: queryKeys.sessions });
    queryClient.invalidateQueries({ queryKey: queryKeys.analytics.all });
    queryClient.invalidateQueries({ queryKey: queryKeys.routineToday });
  };

  // Consume the dashboard's `/workouts/active?start=<templateId>` deep link:
  // start that template's session once the active-session query has resolved.
  // If a session is ALREADY live, we must not create a second one (only one
  // can be active) — just resume it. Drop the query param once handled so a
  // refresh can't silently start a duplicate.
  const searchParams = useSearchParams();
  const startTemplateId = searchParams.get("start");
  const startedFromLink = useRef(false);
  // True from page load until the deep-linked workout exists, so the page
  // shows the skeleton instead of flashing "No active workout" meanwhile.
  const [startingFromLink, setStartingFromLink] = useState(
    Boolean(startTemplateId),
  );

  useEffect(() => {
    if (startedFromLink.current) return;
    // Wait for a FRESH answer: a cached `null` from the last finished workout
    // must not decide "nothing is active" (that would try to start a second
    // workout, which the server now refuses).
    if (startTemplateId && !isFetching) {
      startedFromLink.current = true;
      if (!activeSession) {
        startSession.mutate({ templateId: startTemplateId });
      } else {
        setStartingFromLink(false);
      }
      router.replace("/workouts/active", { scroll: false });
    }
  }, [startTemplateId, isFetching, activeSession, startSession, router]);

  // Finish and discard both go home. Replace, not push: after completion this
  // page has nothing left to show, so Back should not land back on it.
  const goToDashboard = () => {
    router.replace("/dashboard");
  };

  // Skeleton (not "No active workout") while the answer is still coming:
  // first load, a re-check over a stale "none", or a workout being started.
  const waiting =
    isLoading ||
    startingFromLink ||
    startSession.isPending ||
    (!activeSession && isFetching);

  return (
    <main className="min-h-dvh bg-[#0a0c10] pb-28">
      <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6 lg:px-8">
        <Link
          href="/workouts"
          className="text-sm font-semibold text-[#EEFF00] hover:opacity-80"
        >
          ← Back to workouts
        </Link>

        {waiting && !activeSession ? (
          <div className="mt-6">
            <WorkoutSkeleton />
          </div>
        ) : isError ? (
          // Distinct from the empty state: a fetch failure must NOT tell the
          // user there is no active workout when one may well exist and they
          // just lost their connection.
          <div className="mt-6">
            <EmptyState
              title="Could not load your workout"
              message="There was a problem reaching the server. Try again."
              action={{
                label: "Try again",
                onClick: () =>
                  queryClient.invalidateQueries({
                    queryKey: queryKeys.activeSession,
                  }),
              }}
            />
          </div>
        ) : activeSession ? (
          <div className="mt-6">
            <ActiveWorkoutSession
              session={activeSession}
              availableExercises={availableExercises}
              onRefresh={refreshAll}
              onClose={goToDashboard}
              onDiscard={async () => {
                setConfirmDiscardOpen(true);
              }}
              discardPending={discardMutation.isPending}
              refreshKey={queryKeys.activeSession}
            />
          </div>
        ) : (
          <div className="mt-6">
            <EmptyState
              title="No active workout"
              message="Start a workout from the templates page to begin logging sets."
              action={{
                label: "Go to workouts",
                onClick: () => router.push("/workouts"),
              }}
            />
          </div>
        )}

        <ConfirmDialog
          open={confirmDiscardOpen}
          onOpenChange={(open) => {
            if (!open) setConfirmDiscardOpen(false);
          }}
          title="Discard this workout?"
          description="This permanently deletes the workout and every set you have logged in it. This action cannot be undone."
          confirmLabel="Discard"
          onConfirm={() => {
            if (activeSession) {
              discardMutation.mutate(activeSession.id);
            }
            setConfirmDiscardOpen(false);
          }}
        />
      </div>
    </main>
  );
}

/** Placeholder shaped like the workout screen (pinned bar, exercise card,
 *  set rows), so the real content slots in without a jump. */
function WorkoutSkeleton() {
  return (
    <div
      className="space-y-4"
      aria-busy="true"
      aria-label="Loading your workout"
    >
      <div className="rounded-2xl border border-white/10 bg-[#131921]/60 p-4">
        <Skeleton className="h-5 w-40" />
        <Skeleton className="mt-2 h-3 w-24" />
        <div className="mt-4 flex gap-2 overflow-hidden">
          {[28, 24, 32, 20].map((w) => (
            <Skeleton
              key={w}
              className="h-9 shrink-0 rounded-full"
              style={{ width: `${w * 4}px` }}
            />
          ))}
        </div>
      </div>
      <div className="space-y-3 rounded-2xl border border-white/10 bg-[#131921]/60 p-4">
        <Skeleton className="h-6 w-48" />
        <Skeleton className="h-4 w-64" />
        <Skeleton className="h-11 w-full rounded-xl" />
        <div className="space-y-3 rounded-2xl border border-white/10 p-3">
          <Skeleton className="h-3 w-16" />
          <Skeleton className="h-12 w-full rounded-xl" />
          <Skeleton className="h-12 w-full rounded-xl" />
          <Skeleton className="h-14 w-full rounded-2xl" />
        </div>
        <Skeleton className="h-11 w-full rounded-xl" />
      </div>
    </div>
  );
}
