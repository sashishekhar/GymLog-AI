"use client";

import { useEffect, useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Plus, Pencil, Trash2, Play, Pause, Flag, Check } from "lucide-react";
import { GlassSelectSearchable } from "@/components/ui/glass-select-searchable";
import { LoadingDots } from "@/components/ui/loading-dots";
import { useToast } from "@/components/ui/toast";
import { api, getApiErrorMessage } from "@/lib/api";
import { queryKeys } from "@/lib/query-keys";
import { buildSetUpdatePayload } from "@/lib/training";
import { toLocalDateKey } from "@/lib/utils";
import { FormCue } from "@/components/workouts/form-cue";
import { RpePicker } from "@/components/workouts/rpe-picker";
import { NextSetSuggestion } from "@/components/workouts/next-set-suggestion";
import {
  decideForInjuries,
  REGION_LABELS,
  type InjuryRegion,
} from "@/lib/injuries";

type WorkoutSet = {
  id: string;
  order: number;
  weightKg: number | null;
  reps: number | null;
  notes: string | null;
  /** Prisma Decimal — arrives as a string in JSON. */
  rpe?: number | string | null;
};

/** Decimal-or-number RPE from the API → number | null for the picker. */
function toRpe(value: number | string | null | undefined): number | null {
  if (value === null || value === undefined || value === "") return null;
  const n = Number(value);
  return Number.isFinite(n) ? n : null;
}

type WorkoutExercise = {
  id: string;
  order: number;
  notes: string | null;
  targetSets: number | null;
  /** Plan copied from the template at workout start (Decimals arrive as strings). */
  targetRepsMin?: number | null;
  targetRepsMax?: number | null;
  targetRpe?: number | string | null;
  targetWeightKg?: number | string | null;
  targetBasisE1rm?: number | string | null;
  /** Set when the injury profile swapped the template's exercise. */
  swappedFromName?: string | null;
  swapRegion?: InjuryRegion | null;
  exercise: {
    id: string;
    name: string;
    equipment?: string | null;
  };
  sets: WorkoutSet[];
};

type WorkoutSession = {
  id: string;
  name: string;
  status: string;
  notes: string | null;
  /** The scheduled deload this workout was started in, if any. */
  deload?: { volumeCut: number; intensityCut: number; endDate: string } | null;
  workoutExercises: WorkoutExercise[];
};

type Props = {
  session: WorkoutSession;
  availableExercises: Array<{ id: string; name: string }>;
  onRefresh: () => Promise<void>;
  onClose: () => void;
  onDiscard: () => Promise<void>;
  /** The parent's discard mutation in flight. */
  discardPending?: boolean;
  /** Optional extra query key (the hosting page's ["sessions","active"]) that
   *  set-level mutations must ALSO invalidate, so the page's live copy of the
   *  session refreshes in step with the ["sessions", id] detail cache. */
  refreshKey?: readonly unknown[];
};

export function ActiveWorkoutSession({
  session,
  availableExercises,
  onRefresh,
  onClose,
  onDiscard,
  discardPending = false,
  refreshKey,
}: Props) {
  const toast = useToast();
  const queryClient = useQueryClient();
  const [pendingWeight, setPendingWeight] = useState("");
  const [pendingReps, setPendingReps] = useState("");
  const [pendingNotes, setPendingNotes] = useState("");
  const [pendingRpe, setPendingRpe] = useState<number | null>(null);
  const [selectedExerciseToAddId, setSelectedExerciseToAddId] = useState("");
  const [editingSetId, setEditingSetId] = useState<string | null>(null);
  const [editWeight, setEditWeight] = useState("");
  const [editReps, setEditReps] = useState("");
  const [editNotes, setEditNotes] = useState("");
  const [editRpe, setEditRpe] = useState<number | null>(null);
  // Which set's DELETE is in flight. All set rows share one deleteSetMutation
  // object (so they all disable during a delete to prevent concurrency), but
  // this id scopes the spinner/aria-busy to the actual row being deleted
  // instead of lighting up every Delete button in the panel.
  const [pendingDeleteSetId, setPendingDeleteSetId] = useState<string | null>(
    null,
  );
  const [sessionNotes, setSessionNotes] = useState(session.notes ?? "");
  const [selectedExerciseId, setSelectedExerciseId] = useState(
    session.workoutExercises[0]?.id ?? "",
  );

  // Sync the server's saved notes into the draft ONLY when the saved value
  // changes. Deliberately NOT dependent on `session.workoutExercises`: that
  // array is a fresh reference on every refetch (set-level mutation →
  // refreshSession → invalidateQueries(["sessions", id])), so depending on it
  // would overwrite unsaved typed notes — e.g. "Log a set" after typing notes
  // but before "Save notes" — with the still-empty server value, silently
  // wiping the draft. Selection is preserved by the functional updater below
  // and by addExerciseMutation.onSuccess setting it explicitly.
  useEffect(() => {
    setSessionNotes(session.notes ?? "");
    setSelectedExerciseId(
      (current) => current || session.workoutExercises[0]?.id || "",
    );
  }, [session.notes]);

  useEffect(() => {
    if (availableExercises.length > 0) {
      setSelectedExerciseToAddId((current) => {
        if (
          current &&
          availableExercises.some((exercise) => exercise.id === current)
        ) {
          return current;
        }
        return availableExercises[0]?.id ?? "";
      });
    } else {
      setSelectedExerciseToAddId("");
    }
  }, [availableExercises]);

  const selectedExercise = session.workoutExercises.find(
    (exercise) => exercise.id === selectedExerciseId,
  );

  // "Last session: 60kg × 8 · 60kg × 8 · 62.5kg × 6" — the most recent
  // COMPLETED session's sets for the selected exercise, so the user can pick
  // their working weight off last time. Keyed by exerciseId (stable), not the
  // fresh exercise object reference; switches automatically when the user
  // selects a different exercise. Deliberately NOT folded into refreshSession:
  // logging a set on the IN_PROGRESS session does not change previous
  // completed-session performance, so it stays cached until finish invalidates
  // it below.
  const { data: previousPerformance } = useQuery<{
    sets: Array<{
      weightKg: number | string | null;
      reps: number | null;
      order: number;
    }>;
    sessionName: string | null;
    completedAt: string | null;
  }>({
    queryKey: queryKeys.previousPerformance(
      selectedExercise?.exercise.id ?? "",
    ),
    queryFn: () =>
      api.get<{
        sets: Array<{
          weightKg: number | string | null;
          reps: number | null;
          order: number;
        }>;
        sessionName: string | null;
        completedAt: string | null;
      }>(`/api/workouts/exercises/${selectedExercise?.exercise.id}/previous`),
    enabled: Boolean(selectedExercise?.exercise.id),
  });

  // Active injuries, to warn about exercises added by hand (template
  // exercises were already swapped when the workout started).
  const { data: injuries = [] } = useQuery<Array<{ region: InjuryRegion }>>({
    queryKey: queryKeys.injuries,
    queryFn: () => api.get<Array<{ region: InjuryRegion }>>("/api/injuries"),
    staleTime: 5 * 60 * 1000,
  });
  const injuryWarning =
    selectedExercise && !selectedExercise.swappedFromName
      ? decideForInjuries(
          selectedExercise.exercise.name,
          injuries.map((i) => i.region),
        )
      : null;

  const summary = useMemo(() => {
    const totalSets = session.workoutExercises.reduce(
      (count, exercise) => count + exercise.sets.length,
      0,
    );
    const totalVolume = session.workoutExercises.reduce((volume, exercise) => {
      return (
        volume +
        exercise.sets.reduce((sum, set) => {
          if (set.weightKg == null || set.reps == null) {
            return sum;
          }
          return sum + Math.max(0, Number(set.weightKg)) * set.reps;
        }, 0)
      );
    }, 0);

    return {
      totalSets,
      totalVolume,
      exerciseCount: session.workoutExercises.length,
    };
  }, [session.workoutExercises]);

  // Set/exercise-level mutations invalidate ONLY this session's detail key
  // (["sessions", id]), so logging N sets means N cheap single-session
  // refetches — never N full-history refetches of the whole timeline. The
  // coarse ["sessions"] list (history + dashboard streak) is invalidated only
  // on finish/discard, where the coarse aggregates actually change.
  const refreshSession = () => {
    queryClient.invalidateQueries({ queryKey: queryKeys.session(session.id) });
    if (refreshKey) {
      queryClient.invalidateQueries({ queryKey: refreshKey });
    }
  };

  const addExerciseMutation = useMutation({
    mutationFn: (exerciseId: string) =>
      api.post<{ id?: string }>(
        `/api/workouts/sessions/${session.id}/exercises`,
        { exerciseId },
      ),
    onSuccess: (addedExercise, exerciseId) => {
      setSelectedExerciseId(addedExercise?.id ?? exerciseId);
      setSelectedExerciseToAddId(exerciseId);
      void refreshSession();
    },
    onError: (error) =>
      toast.error(
        getApiErrorMessage(
          error,
          "Could not add that exercise. Please try again.",
        ),
      ),
  });

  const addSetMutation = useMutation({
    mutationFn: (payload: {
      exerciseId: string;
      weightKg?: number;
      reps?: number;
      notes?: string;
      rpe?: number;
    }) =>
      api.post(`/api/workouts/exercises/${payload.exerciseId}/sets`, {
        weightKg: payload.weightKg,
        reps: payload.reps,
        notes: payload.notes,
        rpe: payload.rpe,
      }),
    onSuccess: () => {
      // Weight and reps are cleared for the next set; RPE too, because the
      // next set's effort is a fresh judgement, not a carry-over.
      setPendingWeight("");
      setPendingReps("");
      setPendingNotes("");
      setPendingRpe(null);
      void refreshSession();
    },
    onError: (error) =>
      toast.error(
        getApiErrorMessage(error, "Could not save the set. Please try again."),
      ),
  });

  const updateSetMutation = useMutation({
    mutationFn: (payload: {
      setId: string;
      body: {
        weightKg: number | null;
        reps: number | null;
        notes: string | null;
        rpe?: number | null;
      };
    }) => api.patch(`/api/workouts/sets/${payload.setId}`, payload.body),
    onSuccess: (_data, payload) => {
      // While this PATCH was in flight the user may have opened the edit form
      // on a DIFFERENT set (sibling Edit buttons stay enabled during a save).
      // Only clear the editing state if it still refers to the set just saved —
      // otherwise the stale onSuccess wipes the newly-opened edit and discards
      // the user's in-progress typing.
      if (editingSetId === payload.setId) {
        setEditingSetId(null);
        setEditWeight("");
        setEditReps("");
        setEditNotes("");
        setEditRpe(null);
      }
      void refreshSession();
    },
    onError: (error) =>
      toast.error(getApiErrorMessage(error, "Could not update that set.")),
  });

  const deleteSetMutation = useMutation({
    mutationFn: (setId: string) => api.del(`/api/workouts/sets/${setId}`),
    onMutate: (setId) => setPendingDeleteSetId(setId),
    onSuccess: () => void refreshSession(),
    onSettled: () => setPendingDeleteSetId(null),
    onError: (error) =>
      toast.error(getApiErrorMessage(error, "Could not delete that set.")),
  });

  const updateStatusMutation = useMutation({
    mutationFn: (nextStatus: "PAUSED" | "IN_PROGRESS") =>
      api.patch(`/api/workouts/sessions/${session.id}`, { status: nextStatus }),
    onSuccess: (_data, nextStatus) => {
      toast.success(
        nextStatus === "PAUSED"
          ? `Paused ${session.name}.`
          : `Resumed ${session.name}.`,
      );
      void refreshSession();
    },
    onError: (error) =>
      toast.error(
        getApiErrorMessage(error, "Could not update the workout status."),
      ),
  });

  const saveNotesMutation = useMutation({
    mutationFn: (notes: string) =>
      api.patch(`/api/workouts/sessions/${session.id}`, { notes }),
    onSuccess: () => void refreshSession(),
    onError: (error) =>
      toast.error(
        getApiErrorMessage(error, "Could not save the session notes."),
      ),
  });

  const finishMutation = useMutation({
    mutationFn: () =>
      api.patch(`/api/workouts/sessions/${session.id}`, {
        status: "COMPLETED",
      }),
    onSuccess: () => {
      toast.success(`Finished ${session.name}.`);
      // This session's sets become the "last session" reference for the next
      // one, so the previous-performance cache for each logged exercise is now
      // stale. Must be invalidated HERE — onClose unmounts this panel, so a
      // cleanup on unmount would never run the invalidation.
      for (const exercise of session.workoutExercises) {
        void queryClient.invalidateQueries({
          queryKey: queryKeys.previousPerformance(exercise.exercise.id),
        });
      }
      // Invalidate daily analysis so the AI re-analyzes with today's completed workout
      void queryClient.invalidateQueries({
        queryKey: queryKeys.dailyAnalysis(toLocalDateKey(new Date())),
      });
      void onRefresh();
      onClose();
    },
    onError: (error) =>
      toast.error(
        getApiErrorMessage(
          error,
          "Could not finish the workout. Please try again.",
        ),
      ),
  });

  const addExerciseToSession = (exerciseId: string) => {
    if (!exerciseId) {
      toast.error("Choose an exercise before adding it.");
      return;
    }
    addExerciseMutation.mutate(exerciseId);
  };

  const addSet = () => {
    if (!selectedExercise) {
      toast.error("Choose an exercise before logging a set.");
      return;
    }

    // Guard non-finite input (e.g. "1e999" → Infinity) before it rides through
    // JSON.stringify, which coerces non-finite numbers to null and would
    // silently drop the logged value.
    const nextWeight = pendingWeight === "" ? undefined : Number(pendingWeight);
    const nextReps = pendingReps === "" ? undefined : Number(pendingReps);
    if (
      (nextWeight !== undefined && !Number.isFinite(nextWeight)) ||
      (nextReps !== undefined && !Number.isFinite(nextReps))
    ) {
      toast.error("Weight and reps must be valid numbers.");
      return;
    }

    // `order` is omitted and assigned server-side (as _max + 1) — a client
    // "sets.length + 1" guess collides with @@unique([workoutExerciseId, order])
    // after a delete or a rapid double-log, so the set would be rejected.
    addSetMutation.mutate({
      exerciseId: selectedExercise.id,
      weightKg: nextWeight,
      reps: nextReps,
      notes: pendingNotes || undefined,
      rpe: pendingRpe ?? undefined,
    });
  };

  const updateSessionStatus = (nextStatus: "PAUSED" | "IN_PROGRESS") => {
    updateStatusMutation.mutate(nextStatus);
  };

  const saveSessionNotes = () => {
    saveNotesMutation.mutate(sessionNotes);
  };

  const startEditSet = (set: WorkoutSet) => {
    setEditingSetId(set.id);
    setEditWeight(set.weightKg?.toString() ?? "");
    setEditReps(set.reps?.toString() ?? "");
    setEditNotes(set.notes ?? "");
    setEditRpe(toRpe(set.rpe));
  };

  const saveEditedSet = () => {
    if (!editingSetId) {
      return;
    }

    // The empty-input → null mapping (clears a field) is extracted into
    // buildSetUpdatePayload for unit testing; the mapping itself is a straight
    // number coercion, so a non-finite input must be rejected HERE before it
    // rides through JSON.stringify, which would coerce it to null and CLEAR a
    // stored field the user never meant to erase.
    const payload = buildSetUpdatePayload(
      editWeight,
      editReps,
      editNotes,
      editRpe,
    );
    if (
      (payload.weightKg !== null && !Number.isFinite(payload.weightKg)) ||
      (payload.reps !== null && !Number.isFinite(payload.reps))
    ) {
      toast.error("Weight and reps must be valid numbers.");
      return;
    }

    updateSetMutation.mutate({
      setId: editingSetId,
      body: payload,
    });
  };

  const deleteSet = (setId: string) => {
    deleteSetMutation.mutate(setId);
  };

  const finishSession = () => {
    finishMutation.mutate();
  };

  const inputClasses =
    "w-full rounded-xl border border-white/10 bg-[#131921]/60 px-4 py-3 text-sm text-white backdrop-blur-md transition outline-none placeholder:text-[#475569] focus:border-[#eeff00]";

  return (
    <div className="mb-6 space-y-5 rounded-2xl border border-white/10 bg-[#131921]/60 p-6 shadow-2xl backdrop-blur-md">
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="text-xs font-semibold tracking-[0.24em] text-[#eeff00] uppercase">
            Active workout
          </p>
          <h2 className="font-heading mt-1 text-2xl font-bold tracking-tight text-white">
            {session.name}
          </h2>
        </div>
        <button
          type="button"
          onClick={() => void onDiscard()}
          disabled={discardPending}
          aria-busy={discardPending}
          aria-label="Discard workout"
          className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-2 text-sm font-medium text-red-400 transition hover:bg-red-500/20 disabled:cursor-not-allowed disabled:opacity-50"
        >
          {discardPending ? (
            <LoadingDots />
          ) : (
            <>
              <Trash2 className="h-4 w-4" />
              Discard workout
            </>
          )}
        </button>
      </div>

      {session.deload && (
        <div className="rounded-xl border border-sky-400/25 bg-sky-400/5 px-4 py-3 text-sm text-sky-200">
          <span className="font-semibold text-sky-300">Deload week.</span>{" "}
          {session.deload.volumeCut}% fewer sets
          {session.deload.intensityCut > 0
            ? `, ${session.deload.intensityCut}% lighter`
            : ""}
          , effort capped at RPE 7. Recovery is the goal today.
        </div>
      )}

      {/* Summary stats */}
      <div className="grid gap-3 rounded-xl border border-white/10 bg-white/5 p-4 sm:grid-cols-3">
        <div>
          <p className="text-xs font-medium tracking-wider text-[#94a3b8] uppercase">
            Exercises
          </p>
          <p className="font-heading mt-1 text-lg font-bold text-white">
            {summary.exerciseCount}
          </p>
        </div>
        <div>
          <p className="text-xs font-medium tracking-wider text-[#94a3b8] uppercase">
            Sets logged
          </p>
          <p className="font-heading mt-1 text-lg font-bold text-white">
            {summary.totalSets}
          </p>
        </div>
        <div>
          <p className="text-xs font-medium tracking-wider text-[#94a3b8] uppercase">
            Volume
          </p>
          <p className="font-heading mt-1 text-lg font-bold text-white">
            {summary.totalVolume.toFixed(1)} kg
          </p>
        </div>
      </div>

      {/* Add exercise */}
      <div className="space-y-3 rounded-xl border border-white/10 bg-white/5 p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="font-heading text-lg font-bold tracking-tight text-white">
            Exercises in this workout
          </h3>
          <span className="text-sm text-[#94a3b8]">
            Add one to start logging
          </span>
        </div>

        <div className="grid gap-3 sm:grid-cols-[1fr_auto]">
          {availableExercises.length > 0 ? (
            <>
              <GlassSelectSearchable
                value={selectedExerciseToAddId}
                onChange={setSelectedExerciseToAddId}
                placeholder="Select exercise"
                options={availableExercises.map((exercise) => ({
                  value: exercise.id,
                  label: exercise.name,
                }))}
                className={inputClasses}
              />
              <button
                type="button"
                onClick={() => addExerciseToSession(selectedExerciseToAddId)}
                disabled={addExerciseMutation.isPending}
                aria-busy={addExerciseMutation.isPending}
                aria-label="Add exercise"
                className="inline-flex cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-[#eeff00]/20 bg-[#eeff00]/10 px-4 py-2 text-sm font-medium text-[#eeff00] transition hover:bg-[#eeff00]/20 disabled:cursor-not-allowed disabled:opacity-50"
              >
                {addExerciseMutation.isPending ? (
                  <LoadingDots />
                ) : (
                  <>
                    <Plus className="h-4 w-4" />
                    Add exercise
                  </>
                )}
              </button>
            </>
          ) : (
            <div className="rounded-lg border border-dashed border-white/10 bg-[#131921]/60 px-3 py-3 text-sm text-[#94a3b8] sm:col-span-2">
              Create an exercise in the library above before adding it here.
            </div>
          )}
        </div>

        <div className="flex flex-wrap gap-2">
          {session.workoutExercises.map((exercise) => {
            const isComplete = exercise.targetSets
              ? exercise.sets.length >= exercise.targetSets
              : false;
            const isSelected = selectedExerciseId === exercise.id;
            return (
              <button
                key={exercise.id}
                type="button"
                onClick={() => setSelectedExerciseId(exercise.id)}
                className={`cursor-pointer rounded-full border px-3 py-1.5 text-sm transition ${
                  isComplete
                    ? "border-[#eeff00]/20 bg-[#eeff00]/10 font-medium text-[#eeff00]"
                    : isSelected
                      ? "border-[#eeff00]/20 bg-[#eeff00]/10 font-medium text-[#eeff00]"
                      : "border-white/10 bg-white/5 text-[#94a3b8] hover:text-white"
                }`}
              >
                {exercise.exercise.name}
                {isComplete && <span className="ml-1.5 text-[#eeff00]">✓</span>}
              </button>
            );
          })}
        </div>
      </div>

      {/* Log sets for selected exercise */}
      {selectedExercise ? (
        <div className="space-y-4 rounded-xl border border-white/10 bg-white/5 p-4">
          <div className="flex items-center justify-between">
            <h3 className="font-heading text-lg font-bold tracking-tight text-white">
              {selectedExercise.exercise.name}
            </h3>
            <span className="text-sm text-[#94a3b8]">
              {selectedExercise.sets.length} set(s)
            </span>
          </div>

          {selectedExercise.swappedFromName && (
            <p className="rounded-xl border border-white/10 bg-white/5 px-3 py-2 text-sm text-[#94a3b8]">
              Swapped from{" "}
              <span className="text-white">
                {selectedExercise.swappedFromName}
              </span>
              {selectedExercise.swapRegion
                ? ` to protect your ${REGION_LABELS[selectedExercise.swapRegion].toLowerCase()}.`
                : "."}
            </p>
          )}
          {injuryWarning && injuryWarning.action !== "ok" && (
            <p className="rounded-xl border border-amber-400/25 bg-amber-400/5 px-3 py-2 text-sm text-amber-200">
              This exercise loads your{" "}
              {REGION_LABELS[injuryWarning.region].toLowerCase()}.
              {injuryWarning.action === "swap"
                ? ` ${injuryWarning.swapTo} is a safer option.`
                : " Go light and stop if it hurts."}
            </p>
          )}

          <FormCue exerciseId={selectedExercise.exercise.id} />

          <NextSetSuggestion
            exercise={selectedExercise}
            onUse={(weightKg, reps) => {
              setPendingWeight(String(weightKg));
              if (reps) setPendingReps(String(reps));
            }}
          />

          {/* Previous performance — the most recent completed session's work
              sets for this exercise, so the working weight can be picked off
              last time. Hidden when there is nothing to show. */}
          {previousPerformance && previousPerformance.sets.length > 0 ? (
            <p className="text-sm text-[#94a3b8]">
              Last session:{" "}
              <span className="text-white">
                {previousPerformance.sets
                  .map(
                    (set) => `${set.weightKg ?? "—"} kg × ${set.reps ?? "—"}`,
                  )
                  .join(" · ")}
              </span>
            </p>
          ) : null}

          <div className="grid gap-3 sm:grid-cols-3">
            <label className="text-sm font-medium text-white">
              Weight (kg)
              <input
                type="number"
                value={pendingWeight}
                onChange={(event) => setPendingWeight(event.target.value)}
                className={`mt-1 ${inputClasses}`}
              />
            </label>
            <label className="text-sm font-medium text-white">
              Reps
              <input
                type="number"
                value={pendingReps}
                onChange={(event) => setPendingReps(event.target.value)}
                className={`mt-1 ${inputClasses}`}
              />
            </label>
            <label className="text-sm font-medium text-white">
              Notes
              <input
                value={pendingNotes}
                onChange={(event) => setPendingNotes(event.target.value)}
                className={`mt-1 ${inputClasses}`}
              />
            </label>
          </div>

          <RpePicker id="rpe-new" value={pendingRpe} onChange={setPendingRpe} />

          <button
            type="button"
            onClick={() => addSet()}
            disabled={addSetMutation.isPending}
            aria-busy={addSetMutation.isPending}
            aria-label="Log set"
            className="glass-button-lime inline-flex cursor-pointer items-center gap-2 px-5 py-2.5 text-sm disabled:cursor-not-allowed disabled:opacity-60"
          >
            {addSetMutation.isPending ? (
              <LoadingDots />
            ) : (
              <>
                <Check className="h-4 w-4" />
                Log set
              </>
            )}
          </button>

          <div className="space-y-2">
            {selectedExercise.sets.map((set) => (
              <div
                key={set.id}
                className="rounded-lg border border-white/10 bg-[#131921]/60 px-3 py-2 text-sm"
              >
                {editingSetId === set.id ? (
                  <div className="space-y-2">
                    <div className="grid gap-2 sm:grid-cols-3">
                      <input
                        type="number"
                        value={editWeight}
                        onChange={(event) => setEditWeight(event.target.value)}
                        className={`rounded-xl border border-white/10 bg-[#131921]/60 px-3 py-2 text-sm text-white outline-none focus:border-[#eeff00]`}
                        placeholder="Weight"
                      />
                      <input
                        type="number"
                        value={editReps}
                        onChange={(event) => setEditReps(event.target.value)}
                        className={`rounded-xl border border-white/10 bg-[#131921]/60 px-3 py-2 text-sm text-white outline-none focus:border-[#eeff00]`}
                        placeholder="Reps"
                      />
                      <input
                        value={editNotes}
                        onChange={(event) => setEditNotes(event.target.value)}
                        className={`rounded-xl border border-white/10 bg-[#131921]/60 px-3 py-2 text-sm text-white outline-none focus:border-[#eeff00]`}
                        placeholder="Notes"
                      />
                    </div>
                    <RpePicker
                      id={`rpe-edit-${set.id}`}
                      value={editRpe}
                      onChange={setEditRpe}
                    />
                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={() => saveEditedSet()}
                        disabled={updateSetMutation.isPending}
                        aria-busy={updateSetMutation.isPending}
                        aria-label="Save set"
                        className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-[#eeff00]/20 bg-[#eeff00]/10 px-3 py-1.5 text-xs font-medium text-[#eeff00] transition hover:bg-[#eeff00]/20 disabled:cursor-not-allowed disabled:opacity-50"
                      >
                        {updateSetMutation.isPending ? <LoadingDots /> : "Save"}
                      </button>
                      <button
                        type="button"
                        onClick={() => setEditingSetId(null)}
                        className="cursor-pointer rounded-lg border border-white/10 bg-white/5 px-3 py-1.5 text-xs font-medium text-white transition hover:bg-white/10"
                      >
                        Cancel
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-white">
                      Set {set.order}:{" "}
                      <span className="text-[#eeff00]">
                        {set.weightKg ?? "—"}
                      </span>{" "}
                      kg · {set.reps ?? "—"} reps
                      {toRpe(set.rpe) !== null && (
                        <span className="ml-2 rounded-md border border-white/10 bg-white/5 px-1.5 py-0.5 text-xs text-[#94a3b8]">
                          RPE {toRpe(set.rpe)}
                        </span>
                      )}
                    </span>
                    <div className="flex gap-2">
                      <button
                        type="button"
                        className="inline-flex cursor-pointer items-center gap-1 text-sm text-[#eeff00] transition hover:opacity-80"
                        onClick={() => startEditSet(set)}
                      >
                        <Pencil className="h-3.5 w-3.5" />
                        Edit
                      </button>
                      <button
                        type="button"
                        className="inline-flex cursor-pointer items-center gap-1 text-sm text-red-400 transition hover:opacity-80 disabled:cursor-not-allowed disabled:opacity-50"
                        onClick={() => deleteSet(set.id)}
                        disabled={deleteSetMutation.isPending}
                        aria-busy={pendingDeleteSetId === set.id}
                        aria-label="Delete set"
                      >
                        {pendingDeleteSetId === set.id ? (
                          <LoadingDots />
                        ) : (
                          <>
                            <Trash2 className="h-3.5 w-3.5" />
                            Delete
                          </>
                        )}
                      </button>
                    </div>
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      ) : null}

      {/* Session actions */}
      <div className="space-y-3 rounded-xl border border-white/10 bg-white/5 p-4">
        <label className="text-sm font-medium text-white">
          Session notes
          <textarea
            value={sessionNotes}
            onChange={(event) => setSessionNotes(event.target.value)}
            className={`mt-1 min-h-20 ${inputClasses}`}
            placeholder="How did the workout feel?"
          />
        </label>
        <div className="flex flex-wrap gap-3">
          <button
            type="button"
            onClick={() => saveSessionNotes()}
            disabled={saveNotesMutation.isPending}
            aria-busy={saveNotesMutation.isPending}
            aria-label="Save notes"
            className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-white/10 bg-white/5 px-4 py-2 text-sm font-medium text-white transition hover:bg-white/10 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {saveNotesMutation.isPending ? <LoadingDots /> : "Save notes"}
          </button>
          {session.status === "PAUSED" ? (
            <button
              type="button"
              onClick={() => updateSessionStatus("IN_PROGRESS")}
              disabled={updateStatusMutation.isPending}
              aria-busy={updateStatusMutation.isPending}
              aria-label="Resume workout"
              className="glass-button-lime inline-flex cursor-pointer items-center gap-2 px-5 py-2.5 text-sm disabled:cursor-not-allowed disabled:opacity-60"
            >
              {updateStatusMutation.isPending ? (
                <LoadingDots />
              ) : (
                <>
                  <Play className="h-4 w-4 fill-current" />
                  Resume workout
                </>
              )}
            </button>
          ) : (
            <button
              type="button"
              onClick={() => updateSessionStatus("PAUSED")}
              disabled={updateStatusMutation.isPending}
              aria-busy={updateStatusMutation.isPending}
              aria-label="Pause workout"
              className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-white/10 bg-white/5 px-5 py-2.5 text-sm font-medium text-white transition hover:bg-white/10 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {updateStatusMutation.isPending ? (
                <LoadingDots />
              ) : (
                <>
                  <Pause className="h-4 w-4" />
                  Pause workout
                </>
              )}
            </button>
          )}
          <button
            type="button"
            onClick={() => finishSession()}
            disabled={finishMutation.isPending}
            aria-busy={finishMutation.isPending}
            aria-label="Finish workout"
            className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-red-500/30 bg-red-500/10 px-5 py-2.5 text-sm font-medium text-red-400 transition hover:bg-red-500/20 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {finishMutation.isPending ? (
              <LoadingDots />
            ) : (
              <>
                <Flag className="h-4 w-4" />
                Finish workout
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
}
