"use client";

import { useEffect, useMemo, useState } from "react";

import { Button } from "@/components/ui/button";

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
  onStatusMessageChange?: (message: string) => void;
};

export function ActiveWorkoutSession({ session, availableExercises, onRefresh, onClose, onStatusMessageChange }: Props) {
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
    setSelectedExerciseId((current) => current || session.workoutExercises[0]?.id || "");
  }, [session.notes, session.workoutExercises]);

  useEffect(() => {
    if (availableExercises.length > 0) {
      setSelectedExerciseToAddId((current) => {
        if (current && availableExercises.some((exercise) => exercise.id === current)) {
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

    const response = await fetch(`/api/workouts/sessions/${session.id}/exercises`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ exerciseId }),
    });

    if (!response.ok) {
      setActionMessage("Could not add that exercise. Please try again.");
      return;
    }

    const addedExercise = (await response.json().catch(() => null)) as
      | { id?: string }
      | null;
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

    const response = await fetch(`/api/workouts/exercises/${selectedExercise.id}/sets`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        order: selectedExercise.sets.length + 1,
        weightKg: pendingWeight ? Number(pendingWeight) : undefined,
        reps: pendingReps ? Number(pendingReps) : undefined,
        notes: pendingNotes || undefined,
      }),
    });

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
      nextStatus === "PAUSED" ? `Paused ${session.name}.` : `Resumed ${session.name}.`,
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
    const response = await fetch(`/api/workouts/sets/${setId}`, { method: "DELETE" });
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

  return (
    <div className="space-y-5 rounded-2xl border border-border/70 bg-card p-5 shadow-sm">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="text-sm font-medium uppercase tracking-[0.24em] text-muted-foreground">
            Active workout
          </p>
          <h2 className="text-2xl font-semibold">{session.name}</h2>
        </div>
        <Button type="button" variant="outline" onClick={onClose}>
          Close
        </Button>
      </div>

      <div className="grid gap-3 rounded-xl border border-border/70 bg-muted/20 p-4 sm:grid-cols-3">
        <div>
          <p className="text-sm font-medium text-muted-foreground">Exercises</p>
          <p className="mt-1 text-lg font-semibold">{summary.exerciseCount}</p>
        </div>
        <div>
          <p className="text-sm font-medium text-muted-foreground">Sets logged</p>
          <p className="mt-1 text-lg font-semibold">{summary.totalSets}</p>
        </div>
        <div>
          <p className="text-sm font-medium text-muted-foreground">Volume</p>
          <p className="mt-1 text-lg font-semibold">{summary.totalVolume.toFixed(1)} kg</p>
        </div>
      </div>

      <div className="space-y-3 rounded-xl border border-border/70 p-4">
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-lg font-semibold">Exercises in this workout</h3>
          <span className="text-sm text-muted-foreground">Add one to start logging</span>
        </div>

        <div className="grid gap-3 sm:grid-cols-[1fr_auto]">
          {availableExercises.length > 0 ? (
            <>
              <select
                value={selectedExerciseToAddId}
                onChange={(event) => setSelectedExerciseToAddId(event.target.value)}
                className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm outline-none ring-0"
              >
                <option value="">Select exercise</option>
                {availableExercises.map((exercise) => (
                  <option key={exercise.id} value={exercise.id}>
                    {exercise.name}
                  </option>
                ))}
              </select>
              <Button
                type="button"
                variant="outline"
                onClick={() => void addExerciseToSession(selectedExerciseToAddId)}
              >
                Add exercise
              </Button>
            </>
          ) : (
            <div className="sm:col-span-2 rounded-lg border border-dashed border-border/70 bg-muted/20 px-3 py-3 text-sm text-muted-foreground">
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
            className={`rounded-full border px-3 py-1.5 text-sm ${selectedExerciseId === exercise.id ? "border-primary bg-primary text-primary-foreground" : "border-border bg-background"}`}
          >
            {exercise.exercise.name}
          </button>
        ))}
        </div>
      </div>

      {actionMessage ? (
        <div className="rounded-lg border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-sm text-amber-700 dark:text-amber-300">
          {actionMessage}
        </div>
      ) : null}

      {selectedExercise ? (
        <div className="space-y-4 rounded-xl border border-border/70 p-4">
          <div className="flex items-center justify-between">
            <h3 className="text-lg font-semibold">{selectedExercise.exercise.name}</h3>
            <span className="text-sm text-muted-foreground">
              {selectedExercise.sets.length} set(s)
            </span>
          </div>

          <div className="grid gap-3 sm:grid-cols-3">
            <label className="text-sm font-medium text-foreground">
              Weight (kg)
              <input
                type="number"
                value={pendingWeight}
                onChange={(event) => setPendingWeight(event.target.value)}
                className="mt-1 w-full rounded-lg border border-border bg-background px-3 py-2 text-sm outline-none ring-0"
              />
            </label>
            <label className="text-sm font-medium text-foreground">
              Reps
              <input
                type="number"
                value={pendingReps}
                onChange={(event) => setPendingReps(event.target.value)}
                className="mt-1 w-full rounded-lg border border-border bg-background px-3 py-2 text-sm outline-none ring-0"
              />
            </label>
            <label className="text-sm font-medium text-foreground">
              Notes
              <input
                value={pendingNotes}
                onChange={(event) => setPendingNotes(event.target.value)}
                className="mt-1 w-full rounded-lg border border-border bg-background px-3 py-2 text-sm outline-none ring-0"
              />
            </label>
          </div>

          <Button type="button" onClick={() => void addSet()}>
            Log set
          </Button>

          <div className="space-y-2">
            {selectedExercise.sets.map((set) => (
              <div key={set.id} className="rounded-lg bg-muted/30 px-3 py-2 text-sm">
                {editingSetId === set.id ? (
                  <div className="space-y-2">
                    <div className="grid gap-2 sm:grid-cols-3">
                      <input
                        type="number"
                        value={editWeight}
                        onChange={(event) => setEditWeight(event.target.value)}
                        className="rounded-lg border border-border bg-background px-3 py-2 text-sm outline-none ring-0"
                        placeholder="Weight"
                      />
                      <input
                        type="number"
                        value={editReps}
                        onChange={(event) => setEditReps(event.target.value)}
                        className="rounded-lg border border-border bg-background px-3 py-2 text-sm outline-none ring-0"
                        placeholder="Reps"
                      />
                      <input
                        value={editNotes}
                        onChange={(event) => setEditNotes(event.target.value)}
                        className="rounded-lg border border-border bg-background px-3 py-2 text-sm outline-none ring-0"
                        placeholder="Notes"
                      />
                    </div>
                    <div className="flex gap-2">
                      <Button type="button" size="sm" onClick={() => void saveEditedSet()}>
                        Save
                      </Button>
                      <Button type="button" size="sm" variant="outline" onClick={() => setEditingSetId(null)}>
                        Cancel
                      </Button>
                    </div>
                  </div>
                ) : (
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span>
                      Set {set.order}: {set.weightKg ?? "—"} kg · {set.reps ?? "—"} reps
                    </span>
                    <div className="flex gap-2">
                      <button type="button" className="text-sm text-primary" onClick={() => startEditSet(set)}>
                        Edit
                      </button>
                      <button type="button" className="text-sm text-destructive" onClick={() => void deleteSet(set.id)}>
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

      <div className="space-y-3 rounded-xl border border-border/70 p-4">
        <label className="text-sm font-medium text-foreground">
          Session notes
          <textarea
            value={sessionNotes}
            onChange={(event) => setSessionNotes(event.target.value)}
            className="mt-1 min-h-20 w-full rounded-lg border border-border bg-background px-3 py-2 text-sm outline-none ring-0"
            placeholder="How did the workout feel?"
          />
        </label>
        <div className="flex flex-wrap gap-3">
          <Button type="button" variant="outline" onClick={() => void saveSessionNotes()}>
            Save notes
          </Button>
          {session.status === "PAUSED" ? (
            <Button type="button" onClick={() => void updateSessionStatus("IN_PROGRESS")}>
              Resume workout
            </Button>
          ) : (
            <Button type="button" variant="outline" onClick={() => void updateSessionStatus("PAUSED")}>
              Pause workout
            </Button>
          )}
          <Button type="button" variant="outline" onClick={() => void finishSession()}>
            Finish workout
          </Button>
        </div>
      </div>
    </div>
  );
}
