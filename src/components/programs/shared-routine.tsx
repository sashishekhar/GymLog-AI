"use client";

import { useEffect } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import {
  customExercisesNote,
  SharedExerciseList,
  SharedLinkError,
  SharedSkeleton,
  type SharedExercise,
} from "@/components/programs/shared-parts";
import { LoadingDots } from "@/components/ui/loading-dots";
import { useToast } from "@/components/ui/toast";
import { api, ApiError, getApiErrorMessage } from "@/lib/api";
import { WEEK } from "@/lib/programs";
import { queryKeys } from "@/lib/query-keys";
import { cn } from "@/lib/utils";

interface SharedRoutinePreview {
  name: string;
  isOwn: boolean;
  /** Set when the routine is an unchanged built-in program. */
  program: string | null;
  days: Array<{
    dayOfWeek: string;
    isRestDay: boolean;
    workout: number | null;
  }>;
  workouts: Array<{
    name: string;
    description: string | null;
    exercises: SharedExercise[];
  }>;
}

const dayName = (day: string) => day.charAt(0) + day.slice(1).toLowerCase();

/** The landing page for a /share/routine/<code> link. */
export function SharedRoutine({ code }: { code: string }) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const toast = useToast();

  const { data, isLoading, isError, error, refetch } =
    useQuery<SharedRoutinePreview>({
      queryKey: queryKeys.sharedRoutine(code),
      queryFn: () =>
        api.get<SharedRoutinePreview>(`/api/shared-routines/${code}`),
      retry: (count, err) =>
        !(err instanceof ApiError && err.status === 404) && count < 2,
    });

  // Same key and shape as the dashboard's query, so the cache is shared.
  const { data: activeRoutine } = useQuery<{ name: string } | null>({
    queryKey: queryKeys.activeRoutine,
    queryFn: async () =>
      (
        await api.get<{ activeRoutine: { name: string } | null }>(
          "/api/routines/active",
        )
      ).activeRoutine,
  });

  // The server redirects unchanged built-in programs to their page; this
  // covers arriving here by client-side navigation.
  const program = data?.program;
  useEffect(() => {
    if (program) router.replace(`/workouts/programs?program=${program}`);
  }, [program, router]);

  const importRoutine = useMutation({
    mutationFn: (setAsRoutine: boolean) =>
      api.post<{
        routine: { id: string; name: string };
        templates: Array<{ id: string; name: string }>;
        copiedExercises: number;
      }>(`/api/shared-routines/${code}/import`, { setAsRoutine }),
    onSuccess: ({ routine, copiedExercises }, setAsRoutine) => {
      queryClient.invalidateQueries({ queryKey: queryKeys.templates });
      queryClient.invalidateQueries({ queryKey: queryKeys.routines });
      queryClient.invalidateQueries({ queryKey: queryKeys.routineToday });
      if (copiedExercises > 0) {
        queryClient.invalidateQueries({ queryKey: queryKeys.exercises });
      }
      toast.success(
        setAsRoutine
          ? `“${routine.name}” is now your weekly routine.`
          : `“${routine.name}” added to your routines.`,
      );
      router.push("/routines");
    },
    onError: (err) =>
      toast.error(getApiErrorMessage(err, "Could not add this routine.")),
  });

  const gone = error instanceof ApiError && error.status === 404;
  const customCount = new Set(
    data?.workouts.flatMap((w) =>
      w.exercises.filter((e) => e.custom).map((e) => e.name.toLowerCase()),
    ),
  ).size;
  const trainingDays =
    data?.days.filter((d) => !d.isRestDay && d.workout !== null).length ?? 0;
  const pending = importRoutine.isPending;

  return (
    <main className="min-h-dvh bg-[#0a0c10] pb-28">
      <div className="mx-auto max-w-3xl px-4 py-8 sm:px-6 lg:px-8">
        <Link
          href="/routines"
          className="text-sm font-semibold text-[#EEFF00] hover:opacity-80"
        >
          ← Back to routines
        </Link>

        <section className="glass-card mt-6 p-5 sm:p-6">
          {isLoading || program ? (
            <SharedSkeleton />
          ) : isError ? (
            <SharedLinkError gone={gone} noun="routine" onRetry={refetch} />
          ) : data ? (
            <>
              <p className="mb-2 text-xs font-semibold tracking-widest text-[#EEFF00] uppercase">
                SHARED ROUTINE
              </p>
              <h1 className="font-heading text-2xl font-bold tracking-tight break-words text-white">
                {data.name}
              </h1>
              <p className="mt-1 text-sm text-[#94a3b8]">
                {trainingDays} training {trainingDays === 1 ? "day" : "days"} a
                week · {data.workouts.length}{" "}
                {data.workouts.length === 1 ? "workout" : "workouts"}
              </p>

              <ol className="mt-5 divide-y divide-white/5 overflow-hidden rounded-xl border border-white/10 bg-white/[0.03]">
                {WEEK.map((weekday) => {
                  const day = data.days.find((d) => d.dayOfWeek === weekday);
                  const workout =
                    day && !day.isRestDay && day.workout !== null
                      ? data.workouts[day.workout]
                      : null;
                  return (
                    <li
                      key={weekday}
                      className="flex items-center gap-3 px-4 py-2.5 text-sm"
                    >
                      <span className="w-24 shrink-0 text-xs font-semibold tracking-wider text-[#94a3b8] uppercase">
                        {dayName(weekday)}
                      </span>
                      <span
                        className={cn(
                          "min-w-0 truncate",
                          workout
                            ? "font-semibold text-white"
                            : "text-[#475569]",
                        )}
                      >
                        {workout?.name ?? "Rest"}
                      </span>
                    </li>
                  );
                })}
              </ol>

              <div className="mt-6 space-y-3">
                {data.workouts.map((workout, index) => (
                  <details
                    key={`${workout.name}-${index}`}
                    className="group rounded-xl border border-white/10 bg-white/[0.03]"
                  >
                    <summary className="flex cursor-pointer list-none items-center justify-between gap-3 px-4 py-3 [&::-webkit-details-marker]:hidden">
                      <span className="min-w-0">
                        <span className="block truncate text-sm font-semibold text-white">
                          {workout.name}
                        </span>
                        <span className="block text-xs text-[#94a3b8]">
                          {workout.exercises.length}{" "}
                          {workout.exercises.length === 1
                            ? "exercise"
                            : "exercises"}
                        </span>
                      </span>
                      <span
                        aria-hidden
                        className="shrink-0 text-[#94a3b8] transition group-open:rotate-180"
                      >
                        ▾
                      </span>
                    </summary>
                    <div className="border-t border-white/10 p-3">
                      <SharedExerciseList exercises={workout.exercises} />
                    </div>
                  </details>
                ))}
              </div>

              <div className="mt-5 space-y-1 text-xs text-[#94a3b8]">
                {data.isOwn ? (
                  <p>This is your own routine. Adding it makes a copy.</p>
                ) : null}
                {customExercisesNote(customCount) ? (
                  <p>{customExercisesNote(customCount)}</p>
                ) : null}
                <p>
                  You get your own copy of the week and its workouts. Changes
                  either of you make later stay separate.
                </p>
              </div>

              <div className="mt-6 flex flex-col gap-3 sm:flex-row">
                <button
                  type="button"
                  onClick={() => importRoutine.mutate(true)}
                  disabled={pending}
                  aria-busy={pending && importRoutine.variables === true}
                  className="glass-button-lime flex cursor-pointer flex-col items-center justify-center px-5 py-3 text-sm disabled:cursor-not-allowed disabled:opacity-60 sm:flex-1"
                >
                  {pending && importRoutine.variables === true ? (
                    <LoadingDots />
                  ) : (
                    <>
                      <span>Add and make it my week</span>
                      <span className="mt-0.5 text-xs font-normal opacity-70">
                        {activeRoutine
                          ? `Replaces “${activeRoutine.name}”`
                          : "Shows up as today's workout"}
                      </span>
                    </>
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => importRoutine.mutate(false)}
                  disabled={pending}
                  aria-busy={pending && importRoutine.variables === false}
                  className="flex cursor-pointer flex-col items-center justify-center rounded-xl border border-white/10 bg-white/5 px-5 py-3 text-sm font-medium text-white transition hover:bg-white/10 disabled:cursor-not-allowed disabled:opacity-50 sm:flex-1"
                >
                  {pending && importRoutine.variables === false ? (
                    <LoadingDots />
                  ) : (
                    <>
                      <span>Add without switching</span>
                      <span className="mt-0.5 text-xs font-normal text-[#94a3b8]">
                        Keeps your current week active
                      </span>
                    </>
                  )}
                </button>
              </div>
            </>
          ) : null}
        </section>
      </div>
    </main>
  );
}
