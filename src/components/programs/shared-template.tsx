"use client";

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
import { queryKeys } from "@/lib/query-keys";

interface SharedTemplatePreview {
  name: string;
  description: string | null;
  isOwn: boolean;
  exercises: SharedExercise[];
}

/** The landing page for a /share/<code> link: preview, then one-tap import. */
export function SharedTemplate({ code }: { code: string }) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const toast = useToast();

  const { data, isLoading, isError, error, refetch } =
    useQuery<SharedTemplatePreview>({
      queryKey: queryKeys.sharedTemplate(code),
      queryFn: () =>
        api.get<SharedTemplatePreview>(`/api/shared-templates/${code}`),
      retry: (count, err) =>
        !(err instanceof ApiError && err.status === 404) && count < 2,
    });

  const importTemplate = useMutation({
    mutationFn: () =>
      api.post<{
        template: { id: string; name: string };
        copiedExercises: number;
      }>(`/api/shared-templates/${code}/import`),
    onSuccess: ({ template, copiedExercises }) => {
      queryClient.invalidateQueries({ queryKey: queryKeys.templates });
      if (copiedExercises > 0) {
        queryClient.invalidateQueries({ queryKey: queryKeys.exercises });
      }
      toast.success(`“${template.name}” added to your workouts.`);
      router.push("/workouts");
    },
    onError: (err) =>
      toast.error(getApiErrorMessage(err, "Could not add this workout.")),
  });

  const gone = error instanceof ApiError && error.status === 404;
  const customCount = data?.exercises.filter((e) => e.custom).length ?? 0;

  return (
    <main className="min-h-dvh bg-[#0a0c10] pb-28">
      <div className="mx-auto max-w-3xl px-4 py-8 sm:px-6 lg:px-8">
        <Link
          href="/workouts"
          className="text-sm font-semibold text-[#EEFF00] hover:opacity-80"
        >
          ← Back to workouts
        </Link>

        <section className="glass-card mt-6 p-6">
          {isLoading ? (
            <SharedSkeleton />
          ) : isError ? (
            <SharedLinkError gone={gone} noun="workout" onRetry={refetch} />
          ) : data ? (
            <>
              <p className="mb-2 text-xs font-semibold tracking-widest text-[#EEFF00] uppercase">
                SHARED WORKOUT
              </p>
              <h1 className="font-heading text-2xl font-bold tracking-tight break-words text-white">
                {data.name}
              </h1>
              {data.description ? (
                <p className="mt-1 text-sm text-[#94a3b8]">
                  {data.description}
                </p>
              ) : null}

              <div className="mt-5">
                <SharedExerciseList exercises={data.exercises} />
              </div>

              <div className="mt-5 space-y-1 text-xs text-[#94a3b8]">
                {data.isOwn ? (
                  <p>This is your own template. Adding it makes a copy.</p>
                ) : null}
                {customExercisesNote(customCount) ? (
                  <p>{customExercisesNote(customCount)}</p>
                ) : null}
                <p>
                  You get your own copy. Changes either of you make later stay
                  separate.
                </p>
              </div>

              <button
                type="button"
                onClick={() => importTemplate.mutate()}
                disabled={importTemplate.isPending}
                aria-busy={importTemplate.isPending}
                className="glass-button-lime mt-6 inline-flex w-full cursor-pointer items-center justify-center px-5 py-3 text-sm disabled:cursor-not-allowed disabled:opacity-60 sm:w-auto"
              >
                {importTemplate.isPending ? (
                  <LoadingDots />
                ) : (
                  "Add to my workouts"
                )}
              </button>
            </>
          ) : null}
        </section>
      </div>
    </main>
  );
}
