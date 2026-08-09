"use client";

import { useEffect, useMemo, useState } from "react";
import { Plus, Pencil, Trash2, Play, Pause, Flag, Check } from "lucide-react";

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
  exercise: {
    id: string;
    name: string;
  };
  sets: WorkoutSet[];
};

type WorkoutSession = {
  id: string;
  name: string;
  status: string;
  notes: string | null;
  workoutExercises: WorkoutExercise[];
};

type Props = {
  session: WorkoutSession;
  availableExercises: Array<{ id: string; name: string }>;
  onRefresh: () => Promise<void>;
  onClose: () => void;
  onDiscard: () => Promise<void>;
  onStatusMessageChange?: (message: string) => void;
};

export function ActiveWorkoutSession({
  session,
  availableExercises,
  onRefresh,
  onClose,
  onDiscard,
  onStatusMessageChange,
}: Props) {
  const [pendingWeight, setPendingWeight] = useState("");
  const [pendingReps, setPendingReps] = useState("");
  const [pendingNotes, setPendingNotes] = useState("");
  const [actionMessage, setActionMessage] = useState<string | null>(null);
  const [selectedExerciseToAddId, setSelectedExerciseToAddId] = useState("");
  const [editingSetId, setEditingSetId] = useState<string | null>(null);
  const [editWeight, setEditWeight] = useState("");
  const [editReps, setEditReps] = useState("");
  const [editNotes, setEditNotes] = useState("");
  const [sessionNotes, setSessionNotes] = useState(session.notes ?? "");
  const [selectedExerciseId, setSelectedExerciseId] = useState(
    session.workoutExercises[0]?.id ?? "",
  );

  useEffect(() => {
    setSessionNotes(session.notes ?? "");
    setSelectedExerciseId(
      (current) => current || session.workoutExercises[0]?.id || "",
    );
  }, [session.notes, session.workoutExercises]);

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
          return sum + set.weightKg * set.reps;
        }, 0)
      );
    }, 0);

    return {
      totalSets,
      totalVolume,
      exerciseCount: session.workoutExercises.length,
    };
  }, [session.workoutExercises]);

  const addExerciseToSession = async (exerciseId: string) => {
    if (!exerciseId) {
      setActionMessage("Choose an exercise before adding it.");
      return;
    }

    const response = await fetch(
      `/api/workouts/sessions/${session.id}/exercises`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ exerciseId }),
      },
    );

    if (!response.ok) {
      setActionMessage("Could not add that exercise. Please try again.");
      return;
    }

    const addedExercise = (await response.json().catch(() => null)) as {
      id?: string;
    } | null;
    setSelectedExerciseId(addedExercise?.id ?? exerciseId);
    setSelectedExerciseToAddId(exerciseId);
    setActionMessage(null);
    await onRefresh();
  };

  const addSet = async () => {
    if (!selectedExercise) {
      setActionMessage("Choose an exercise before logging a set.");
      return;
    }

    const response = await fetch(
      `/api/workouts/exercises/${selectedExercise.id}/sets`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          order: selectedExercise.sets.length + 1,
          weightKg: pendingWeight ? Number(pendingWeight) : undefined,
          reps: pendingReps ? Number(pendingReps) : undefined,
          notes: pendingNotes || undefined,
        }),
      },
    );

    if (!response.ok) {
      setActionMessage("Could not save the set. Please try again.");
      return;
    }

    setPendingWeight("");
    setPendingReps("");
    setPendingNotes("");
    setActionMessage(null);
    await onRefresh();
  };

  const updateSessionStatus = async (nextStatus: "PAUSED" | "IN_PROGRESS") => {
    const response = await fetch(`/api/workouts/sessions/${session.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status: nextStatus }),
    });

    if (!response.ok) {
      setActionMessage("Could not update the workout status.");
      return;
    }

    setActionMessage(null);
    onStatusMessageChange?.(
      nextStatus === "PAUSED"
        ? `Paused ${session.name}.`
        : `Resumed ${session.name}.`,
    );
    await onRefresh();
  };

  const saveSessionNotes = async () => {
    const response = await fetch(`/api/workouts/sessions/${session.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ notes: sessionNotes }),
    });

    if (!response.ok) {
      setActionMessage("Could not save the session notes.");
      return;
    }

    setActionMessage(null);
    await onRefresh();
  };

  const startEditSet = (set: WorkoutSet) => {
    setEditingSetId(set.id);
    setEditWeight(set.weightKg?.toString() ?? "");
    setEditReps(set.reps?.toString() ?? "");
    setEditNotes(set.notes ?? "");
  };

  const saveEditedSet = async () => {
    if (!editingSetId) {
      return;
    }

    const response = await fetch(`/api/workouts/sets/${editingSetId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        weightKg: editWeight ? Number(editWeight) : undefined,
        reps: editReps ? Number(editReps) : undefined,
        notes: editNotes || undefined,
      }),
    });

    if (!response.ok) {
      setActionMessage("Could not update that set.");
      return;
    }

    setEditingSetId(null);
    setEditWeight("");
    setEditReps("");
    setEditNotes("");
    setActionMessage(null);
    await onRefresh();
  };

  const deleteSet = async (setId: string) => {
    const response = await fetch(`/api/workouts/sets/${setId}`, {
      method: "DELETE",
    });
    if (!response.ok) {
      setActionMessage("Could not delete that set.");
      return;
    }

    setActionMessage(null);
    await onRefresh();
  };

  const finishSession = async () => {
    const response = await fetch(`/api/workouts/sessions/${session.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status: "COMPLETED" }),
    });

    if (!response.ok) {
      setActionMessage("Could not finish the workout. Please try again.");
      return;
    }

    setActionMessage(null);
    onStatusMessageChange?.(`Finished ${session.name}.`);
    await onRefresh();
    onClose();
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
          className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-2 text-sm font-medium text-red-400 transition hover:bg-red-500/20"
        >
          <Trash2 className="h-4 w-4" />
          Discard workout
        </button>
      </div>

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
              <select
                value={selectedExerciseToAddId}
                onChange={(event) =>
                  setSelectedExerciseToAddId(event.target.value)
                }
                className={inputClasses}
              >
                <option value="">Select exercise</option>
                {availableExercises.map((exercise) => (
                  <option key={exercise.id} value={exercise.id}>
                    {exercise.name}
                  </option>
                ))}
              </select>
              <button
                type="button"
                onClick={() =>
                  void addExerciseToSession(selectedExerciseToAddId)
                }
                className="inline-flex cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-[#eeff00]/20 bg-[#eeff00]/10 px-4 py-2 text-sm font-medium text-[#eeff00] transition hover:bg-[#eeff00]/20"
              >
                <Plus className="h-4 w-4" />
                Add exercise
              </button>
            </>
          ) : (
            <div className="rounded-lg border border-dashed border-white/10 bg-[#131921]/60 px-3 py-3 text-sm text-[#94a3b8] sm:col-span-2">
              Create an exercise in the library above before adding it here.
            </div>
          )}
        </div>

        <div className="flex flex-wrap gap-2">
          {session.workoutExercises.map((exercise) => (
            <button
              key={exercise.id}
              type="button"
              onClick={() => setSelectedExerciseId(exercise.id)}
              className={`cursor-pointer rounded-full border px-3 py-1.5 text-sm transition ${
                selectedExerciseId === exercise.id
                  ? "border-[#eeff00]/20 bg-[#eeff00]/10 font-medium text-[#eeff00]"
                  : "border-white/10 bg-white/5 text-[#94a3b8] hover:text-white"
              }`}
            >
              {exercise.exercise.name}
            </button>
          ))}
        </div>
      </div>

      {actionMessage ? (
        <div className="rounded-lg border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-sm text-amber-300">
          {actionMessage}
        </div>
      ) : null}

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

          <button
            type="button"
            onClick={() => void addSet()}
            className="glass-button-lime inline-flex cursor-pointer items-center gap-2 px-5 py-2.5 text-sm"
          >
            <Check className="h-4 w-4" />
            Log set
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
                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={() => void saveEditedSet()}
                        className="cursor-pointer rounded-lg border border-[#eeff00]/20 bg-[#eeff00]/10 px-3 py-1.5 text-xs font-medium text-[#eeff00] transition hover:bg-[#eeff00]/20"
                      >
                        Save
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
                        className="inline-flex cursor-pointer items-center gap-1 text-sm text-red-400 transition hover:opacity-80"
                        onClick={() => void deleteSet(set.id)}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        Delete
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
            onClick={() => void saveSessionNotes()}
            className="cursor-pointer rounded-xl border border-white/10 bg-white/5 px-4 py-2 text-sm font-medium text-white transition hover:bg-white/10"
          >
            Save notes
          </button>
          {session.status === "PAUSED" ? (
            <button
              type="button"
              onClick={() => void updateSessionStatus("IN_PROGRESS")}
              className="glass-button-lime inline-flex cursor-pointer items-center gap-2 px-5 py-2.5 text-sm"
            >
              <Play className="h-4 w-4 fill-current" />
              Resume workout
            </button>
          ) : (
            <button
              type="button"
              onClick={() => void updateSessionStatus("PAUSED")}
              className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-white/10 bg-white/5 px-5 py-2.5 text-sm font-medium text-white transition hover:bg-white/10"
            >
              <Pause className="h-4 w-4" />
              Pause workout
            </button>
          )}
          <button
            type="button"
            onClick={() => void finishSession()}
            className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-red-500/30 bg-red-500/10 px-5 py-2.5 text-sm font-medium text-red-400 transition hover:bg-red-500/20"
          >
            <Flag className="h-4 w-4" />
            Finish workout
          </button>
        </div>
      </div>
    </div>
  );
}
