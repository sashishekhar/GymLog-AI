"use client";

import { useState, useMemo } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import Link from "next/link";
import { CircleHelp, Copy, Pencil } from "lucide-react";
import {
  DemoThumb,
  useExerciseInfo,
} from "@/components/exercises/exercise-info";
import { GlassSelect } from "@/components/ui/glass-select";
import { SkeletonChart } from "@/components/ui/skeleton";
import { EmptyState } from "@/components/ui/empty-state";
import { useToast } from "@/components/ui/toast";
import { NameDialog } from "@/components/ui/name-dialog";
import { api, getApiErrorMessage } from "@/lib/api";
import { queryKeys } from "@/lib/query-keys";
import { enumLabel } from "@/lib/utils";

interface Exercise {
  id: string;
  name: string;
  primaryMuscleGroup: string;
  category: string;
  equipment: string | null;
  force: string | null;
  mechanic: string | null;
  isPublic: boolean;
  secondaryMuscles?: string[];
  demoKey?: string | null;
  videoUrl?: string | null;
}

/** Which dialog is open, for which exercise. */
type NameAction = { kind: "clone" | "rename"; exercise: Exercise } | null;

const categories = [
  "All",
  "STRENGTH",
  "BODYWEIGHT",
  "CARDIO",
  "MOBILITY",
  "OTHER",
];
const muscleGroups = [
  "All",
  "Chest",
  "Back",
  "Shoulders",
  "Quads",
  "Hamstrings",
  "Glutes",
  "Calves",
  "Biceps",
  "Triceps",
  "Core",
  "Cardio",
  "Hip Flexors",
  "Full Body",
];

export function ExerciseLibrary() {
  // Shares queryKeys.exercises with the workout workspace's create-exercise
  // flow and the PRs page, so a newly created exercise shows up in the grid
  // here (the API's `scope` defaults to "all", i.e. the same result set as a
  // bare /api/exercises — the inline ["exercises","all"] key that used to live
  // here was only kept fresh by prefix-match luck, not by the shared-key
  // invariant).
  const { data: exercises = [], isLoading } = useQuery<Exercise[]>({
    queryKey: queryKeys.exercises,
    queryFn: () => api.get<Exercise[]>("/api/exercises"),
  });

  const toast = useToast();
  const queryClient = useQueryClient();
  const showExerciseInfo = useExerciseInfo();
  const [action, setAction] = useState<NameAction>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const openAction = (kind: "clone" | "rename", exercise: Exercise) => {
    setActionError(null);
    setAction({ kind, exercise });
  };

  const nameMutation = useMutation({
    mutationFn: ({
      kind,
      exercise,
      name,
    }: {
      kind: "clone" | "rename";
      exercise: Exercise;
      name: string;
    }) =>
      kind === "clone"
        ? api.post<Exercise>(`/api/exercises/${exercise.id}/clone`, { name })
        : api.patch<Exercise>(`/api/exercises/${exercise.id}`, { name }),
    onSuccess: (saved, { kind, exercise }) => {
      setAction(null);
      toast.success(
        kind === "clone"
          ? `Created "${saved.name}" from ${exercise.name}.`
          : `Renamed to "${saved.name}".`,
      );
      void queryClient.invalidateQueries({ queryKey: queryKeys.exercises });
      if (kind === "rename") {
        // The name is shown in templates, history and analytics too.
        void queryClient.invalidateQueries({ queryKey: queryKeys.templates });
        void queryClient.invalidateQueries({ queryKey: queryKeys.sessions });
        void queryClient.invalidateQueries({
          queryKey: queryKeys.analytics.all,
        });
      }
    },
    // Shown inside the dialog (e.g. a duplicate name) so the user can fix it
    // without retyping.
    onError: (error) =>
      setActionError(
        getApiErrorMessage(error, "Could not save. Please try again."),
      ),
  });

  const [search, setSearch] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("All");
  const [muscleFilter, setMuscleFilter] = useState("All");

  const filtered = useMemo(() => {
    return exercises.filter((ex) => {
      if (search && !ex.name.toLowerCase().includes(search.toLowerCase()))
        return false;
      if (categoryFilter !== "All" && ex.category !== categoryFilter)
        return false;
      if (muscleFilter !== "All" && ex.primaryMuscleGroup !== muscleFilter)
        return false;
      return true;
    });
  }, [exercises, search, categoryFilter, muscleFilter]);

  return (
    <main className="min-h-dvh bg-[#0a0c10] pb-28 text-white">
      <section className="mx-auto flex w-full max-w-6xl flex-col gap-8 px-4 py-8 sm:px-6 lg:px-8">
        <div className="flex flex-col gap-3">
          <Link
            href="/workouts"
            className="text-sm font-semibold text-[#eeff00] transition hover:opacity-80"
          >
            ← Back to workouts
          </Link>
          <h1 className="font-heading text-3xl font-bold tracking-tight text-white sm:text-4xl">
            Exercise library
          </h1>
          <p className="max-w-2xl text-sm leading-7 text-[#94a3b8] sm:text-base">
            Browse {exercises.length} exercises across{" "}
            {new Set(exercises.map((ex) => ex.primaryMuscleGroup)).size} muscle
            groups. Use the search and filters to find what you need.
          </p>
        </div>

        {/* Search + Filters */}
        <div className="flex flex-col gap-4 sm:flex-row sm:items-end">
          <div className="flex-1">
            <label className="mb-1 block text-sm font-medium text-white">
              Search
            </label>
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search exercises..."
              className="w-full rounded-xl border border-white/10 bg-[#131921]/60 px-4 py-3 text-sm text-white backdrop-blur-md transition outline-none focus:border-[#eeff00]"
            />
          </div>
          <div className="w-full sm:w-48">
            <label className="mb-1 block text-sm font-medium text-white">
              Category
            </label>
            <GlassSelect
              value={categoryFilter}
              onChange={setCategoryFilter}
              options={categories.map((c) => ({
                value: c,
                label: c === "All" ? c : enumLabel(c),
              }))}
            />
          </div>
          <div className="w-full sm:w-48">
            <label className="mb-1 block text-sm font-medium text-white">
              Muscle group
            </label>
            <GlassSelect
              value={muscleFilter}
              onChange={setMuscleFilter}
              options={muscleGroups.map((m) => ({ value: m, label: m }))}
            />
          </div>
          <p className="shrink-0 text-sm text-[#94a3b8] sm:pb-3">
            {filtered.length} exercises
          </p>
        </div>

        {/* Exercise grid */}
        {isLoading ? (
          <SkeletonChart />
        ) : filtered.length === 0 ? (
          <EmptyState
            title="No exercises found"
            message="Nothing matches your current search and filters."
            action={{
              label: "Clear filters",
              onClick: () => {
                setSearch("");
                setCategoryFilter("All");
                setMuscleFilter("All");
              },
            }}
          />
        ) : (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {filtered.map((ex) => (
              <div
                key={ex.id}
                className="flex flex-col rounded-2xl border border-white/10 bg-[#131921]/60 p-5 backdrop-blur-md"
              >
                <div className="mb-3 flex items-start gap-3">
                  <button
                    type="button"
                    onClick={() => showExerciseInfo(ex)}
                    aria-label={`How to do ${ex.name}`}
                    className="shrink-0 cursor-pointer rounded-xl transition hover:opacity-80"
                  >
                    <DemoThumb
                      exercise={ex}
                      className="size-14 rounded-xl"
                      videoBadge
                    />
                  </button>
                  <h3 className="font-heading min-w-0 flex-1 pt-0.5 text-lg leading-snug font-bold tracking-tight break-words text-white">
                    {ex.name}
                  </h3>
                  {!ex.isPublic && (
                    <span className="mt-1 shrink-0 rounded-full border border-[#eeff00]/20 bg-[#eeff00]/10 px-2 py-0.5 text-[10px] font-medium text-[#eeff00]">
                      Custom
                    </span>
                  )}
                </div>
                <div className="mb-3 flex flex-wrap gap-2 text-xs">
                  <span className="rounded-md border border-white/10 bg-white/5 px-2 py-1 text-[#94a3b8]">
                    {ex.primaryMuscleGroup}
                  </span>
                  <span className="rounded-md border border-white/10 bg-white/5 px-2 py-1 text-[#94a3b8]">
                    {enumLabel(ex.category)}
                  </span>
                  {ex.equipment && (
                    <span className="rounded-md border border-white/10 bg-white/5 px-2 py-1 text-[#94a3b8]">
                      {ex.equipment}
                    </span>
                  )}
                  {ex.force && (
                    <span className="rounded-md border border-white/10 bg-white/5 px-2 py-1 text-[#94a3b8]">
                      {enumLabel(ex.force)}
                    </span>
                  )}
                  {ex.mechanic && (
                    <span className="rounded-md border border-white/10 bg-white/5 px-2 py-1 text-[#94a3b8]">
                      {enumLabel(ex.mechanic)}
                    </span>
                  )}
                </div>
                <div className="mt-auto flex flex-wrap gap-x-4 gap-y-2 border-t border-white/5 pt-3">
                  <button
                    type="button"
                    onClick={() => showExerciseInfo(ex)}
                    className="inline-flex cursor-pointer items-center gap-1.5 text-sm text-[#94a3b8] transition hover:text-[#eeff00]"
                  >
                    <CircleHelp className="h-3.5 w-3.5" aria-hidden />
                    How to
                  </button>
                  <button
                    type="button"
                    onClick={() => openAction("clone", ex)}
                    aria-label={`Clone ${ex.name}`}
                    className="inline-flex cursor-pointer items-center gap-1.5 text-sm text-[#94a3b8] transition hover:text-[#eeff00]"
                  >
                    <Copy className="h-3.5 w-3.5" aria-hidden />
                    Clone
                  </button>
                  {!ex.isPublic && (
                    <button
                      type="button"
                      onClick={() => openAction("rename", ex)}
                      aria-label={`Rename ${ex.name}`}
                      className="inline-flex cursor-pointer items-center gap-1.5 text-sm text-[#94a3b8] transition hover:text-[#eeff00]"
                    >
                      <Pencil className="h-3.5 w-3.5" aria-hidden />
                      Rename
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      <NameDialog
        open={action !== null}
        onOpenChange={(open) => {
          if (!open) setAction(null);
        }}
        title={action?.kind === "rename" ? "Rename exercise" : "Clone exercise"}
        description={
          action?.kind === "rename"
            ? "Your history stays with the exercise under its new name."
            : `Make your own variation of ${action?.exercise.name ?? "this exercise"} (e.g. a tempo or paused version). It keeps the muscles and equipment, and its progress is tracked separately.`
        }
        initialName={
          action?.kind === "rename"
            ? action.exercise.name
            : action
              ? `${action.exercise.name} (variation)`
              : ""
        }
        submitLabel={action?.kind === "rename" ? "Rename" : "Create copy"}
        pending={nameMutation.isPending}
        error={actionError}
        onSubmit={(name) => {
          if (!action) return;
          setActionError(null);
          nameMutation.mutate({
            kind: action.kind,
            exercise: action.exercise,
            name,
          });
        }}
      />
    </main>
  );
}
