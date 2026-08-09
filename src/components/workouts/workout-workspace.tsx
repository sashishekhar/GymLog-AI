"use client";

import { useEffect, useState } from "react";
import Link from "next/link";

import { ActiveWorkoutSession } from "@/components/workouts/active-workout-session";
import { ExerciseSelector } from "@/components/exercises/exercise-selector";
import { GlassSelect } from "@/components/ui/glass-select";
import { useToast } from "@/components/ui/toast";
import { EmptyState } from "@/components/ui/empty-state";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";

type Exercise = {
  id: string;
  name: string;
  primaryMuscleGroup: string;
  category: string;
  equipment: string | null;
  instructions: string | null;
  isPublic: boolean;
};

type TemplateExercise = {
  id: string;
  order: number;
  targetSets: number | null;
  targetRepsMin: number | null;
  targetRepsMax: number | null;
  notes: string | null;
  exercise: Exercise;
};

type WorkoutTemplate = {
  id: string;
  name: string;
  description: string | null;
  templateExercises: TemplateExercise[];
};

type WorkoutSession = {
  id: string;
  name: string;
  status: string;
  notes: string | null;
  startedAt?: string;
  completedAt?: string | null;
  workoutExercises: Array<{
    id: string;
    order: number;
    notes: string | null;
    exercise: {
      id: string;
      name: string;
    };
    sets: Array<{
      id: string;
      order: number;
      weightKg: number | null;
      reps: number | null;
      notes: string | null;
    }>;
  }>;
};

type TemplateExerciseInput = {
  exerciseId: string;
  order: number;
  targetSets?: number;
  targetRepsMin?: number;
  targetRepsMax?: number;
  notes?: string;
};

export function WorkoutWorkspace() {
  const [exercises, setExercises] = useState<Exercise[]>([]);
  const [templates, setTemplates] = useState<WorkoutTemplate[]>([]);
  const [exerciseName, setExerciseName] = useState("");
  const [primaryMuscleGroup, setPrimaryMuscleGroup] = useState("");
  const [exerciseCategory, setExerciseCategory] = useState("STRENGTH");
  const [exerciseEquipment, setExerciseEquipment] = useState("");
  const [templateName, setTemplateName] = useState("");
  const [templateDescription, setTemplateDescription] = useState("");
  const [templateExercises, setTemplateExercises] = useState<
    TemplateExerciseInput[]
  >([{ exerciseId: "", order: 1 }]);
  const [sessions, setSessions] = useState<WorkoutSession[]>([]);
  const [activeSession, setActiveSession] = useState<WorkoutSession | null>(
    null,
  );
  const [templateToDelete, setTemplateToDelete] =
    useState<WorkoutTemplate | null>(null);
  const toast = useToast();

  const loadData = async () => {
    const [exercisesResponse, templatesResponse, sessionsResponse] =
      await Promise.all([
        fetch("/api/exercises"),
        fetch("/api/templates"),
        fetch("/api/workouts/sessions"),
      ]);

    if (exercisesResponse.ok) {
      setExercises(await exercisesResponse.json());
    }

    if (templatesResponse.ok) {
      setTemplates(await templatesResponse.json());
    }

    if (sessionsResponse.ok) {
      const nextSessions = await sessionsResponse.json();
      setSessions(nextSessions);
      setActiveSession((current) => {
        if (!current) {
          return null;
        }

        return (
          nextSessions.find(
            (session: WorkoutSession) => session.id === current.id,
          ) ?? null
        );
      });
    }
  };

  useEffect(() => {
    void loadData();
  }, []);

  const addExerciseRow = () => {
    setTemplateExercises((current) => [
      ...current,
      { exerciseId: "", order: current.length + 1 },
    ]);
  };

  const updateExerciseRow = (
    index: number,
    field: keyof TemplateExerciseInput,
    value: string | number,
  ) => {
    setTemplateExercises((current) =>
      current.map((row, rowIndex) =>
        rowIndex === index ? { ...row, [field]: value } : row,
      ),
    );
  };

  const removeExerciseRow = (index: number) => {
    setTemplateExercises((current) =>
      current.filter((_, rowIndex) => rowIndex !== index),
    );
  };

  const handleCreateExercise = async (event: React.FormEvent) => {
    event.preventDefault();

    const response = await fetch("/api/exercises", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: exerciseName,
        primaryMuscleGroup,
        category: exerciseCategory,
        equipment: exerciseEquipment || undefined,
      }),
    });

    if (!response.ok) {
      toast.error("Could not create the exercise.");
      return;
    }

    setExerciseName("");
    setPrimaryMuscleGroup("");
    setExerciseCategory("STRENGTH");
    setExerciseEquipment("");
    toast.success("Exercise created.");
    await loadData();
  };

  const handleCreateTemplate = async (event: React.FormEvent) => {
    event.preventDefault();

    const response = await fetch("/api/templates", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: templateName,
        description: templateDescription || undefined,
        exercises: templateExercises.filter((exercise) => exercise.exerciseId),
      }),
    });

    if (!response.ok) {
      toast.error("Could not create the template.");
      return;
    }

    setTemplateName("");
    setTemplateDescription("");
    setTemplateExercises([{ exerciseId: "", order: 1 }]);
    toast.success("Template created.");
    await loadData();
  };

  const deleteTemplate = async (templateId: string) => {
    const response = await fetch(`/api/templates/${templateId}`, {
      method: "DELETE",
    });

    if (!response.ok) {
      toast.error("Could not delete the template.");
      return;
    }

    toast.success("Template removed.");
    await loadData();
  };

  const startSession = async (templateId: string) => {
    const response = await fetch("/api/workouts/sessions", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ templateId }),
    });

    if (!response.ok) {
      toast.error("Could not start the workout.");
      return;
    }

    const nextSession = await response.json();
    setActiveSession(nextSession);
    toast.success(`Started ${nextSession.name}.`);
    await loadData();
  };

  const startBlankSession = async () => {
    const response = await fetch("/api/workouts/sessions", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name: "Quick workout" }),
    });

    if (!response.ok) {
      toast.error("Could not start a blank workout.");
      return;
    }

    const nextSession = await response.json();
    setActiveSession(nextSession);
    toast.success(`Started ${nextSession.name}.`);
    await loadData();
  };

  const discardSession = async (sessionId: string) => {
    const response = await fetch(`/api/workouts/sessions/${sessionId}`, {
      method: "DELETE",
    });

    if (!response.ok) {
      toast.error("Could not discard the workout.");
      return;
    }

    setActiveSession(null);
    toast.success("Workout discarded.");
    await loadData();
  };

  const groupedSessions = sessions.reduce<Record<string, WorkoutSession[]>>(
    (groups, session) => {
      const dateKey = session.startedAt
        ? new Date(session.startedAt).toISOString().slice(0, 10)
        : new Date().toISOString().slice(0, 10);

      if (!groups[dateKey]) {
        groups[dateKey] = [];
      }

      groups[dateKey].push(session);
      return groups;
    },
    {},
  );

  const formatDayLabel = (value: string) => {
    const date = new Date(value);
    return date.toLocaleDateString(undefined, {
      month: "short",
      day: "numeric",
      year: "numeric",
    });
  };

  return (
    <main className="min-h-dvh bg-[#0a0c10] pb-28">
      <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
        <div className="mb-8 flex flex-col gap-3">
          <Link
            href="/dashboard"
            className="text-sm font-semibold text-[#EEFF00] hover:opacity-80"
          >
            ← Back to dashboard
          </Link>

          <h1 className="font-heading text-3xl font-bold tracking-tight text-white sm:text-4xl">
            Workout templates
          </h1>
          <p className="max-w-2xl text-sm leading-7 text-[#94a3b8]">
            Start building the workout system with reusable exercises and
            templates.
          </p>
        </div>

        <div className="grid gap-6">
          <section className="glass-card p-6">
            <div className="mb-6">
              <p className="mb-2 text-xs font-semibold tracking-widest text-[#EEFF00] uppercase">
                CREATE EXERCISE
              </p>
              <h2 className="font-heading text-xl font-bold tracking-tight text-white">
                New exercise
              </h2>
              <p className="mt-1 text-sm text-[#94a3b8]">
                Add a reusable exercise that can be used inside templates.
              </p>
            </div>
            <form className="space-y-4" onSubmit={handleCreateExercise}>
              <div className="grid gap-4 sm:grid-cols-2">
                <label className="text-sm font-medium text-white">
                  Exercise name
                  <input
                    value={exerciseName}
                    onChange={(event) => setExerciseName(event.target.value)}
                    className="mt-1 w-full rounded-xl border border-white/10 bg-[#131921]/60 px-4 py-3 text-sm text-white backdrop-blur-md transition outline-none placeholder:text-[#475569] focus:border-[#EEFF00]"
                    placeholder="Bench press"
                  />
                </label>
                <label className="text-sm font-medium text-white">
                  Primary muscle group
                  <input
                    value={primaryMuscleGroup}
                    onChange={(event) =>
                      setPrimaryMuscleGroup(event.target.value)
                    }
                    className="mt-1 w-full rounded-xl border border-white/10 bg-[#131921]/60 px-4 py-3 text-sm text-white backdrop-blur-md transition outline-none placeholder:text-[#475569] focus:border-[#EEFF00]"
                    placeholder="Chest"
                  />
                </label>
              </div>
              <div className="grid gap-4 sm:grid-cols-2">
                <label className="text-sm font-medium text-white">
                  Category
                  <GlassSelect
                    value={exerciseCategory}
                    onChange={setExerciseCategory}
                    options={[
                      { value: "STRENGTH", label: "Strength" },
                      { value: "CARDIO", label: "Cardio" },
                      { value: "MOBILITY", label: "Mobility" },
                      { value: "BODYWEIGHT", label: "Bodyweight" },
                      { value: "OTHER", label: "Other" },
                    ]}
                    className="mt-1"
                  />
                </label>
                <label className="text-sm font-medium text-white">
                  Equipment
                  <input
                    value={exerciseEquipment}
                    onChange={(event) =>
                      setExerciseEquipment(event.target.value)
                    }
                    className="mt-1 w-full rounded-xl border border-white/10 bg-[#131921]/60 px-4 py-3 text-sm text-white backdrop-blur-md transition outline-none placeholder:text-[#475569] focus:border-[#EEFF00]"
                    placeholder="Barbell"
                  />
                </label>
              </div>
              <button
                type="submit"
                className="glass-button-lime inline-flex cursor-pointer items-center gap-2 px-5 py-2.5 text-sm"
              >
                Save exercise
              </button>
            </form>
          </section>

          <section id="create-template-form" className="glass-card mb-6 p-6">
            <div className="mb-6">
              <p className="mb-2 text-xs font-semibold tracking-widest text-[#EEFF00] uppercase">
                CREATE TEMPLATE
              </p>
              <h2 className="font-heading text-xl font-bold tracking-tight text-white">
                Create workout template
              </h2>
              <p className="mt-1 text-sm text-[#94a3b8]">
                Build a repeatable workout structure from your exercise library.
              </p>
            </div>
            <form className="space-y-4" onSubmit={handleCreateTemplate}>
              <label className="text-sm font-medium text-white">
                Template name
                <input
                  value={templateName}
                  onChange={(event) => setTemplateName(event.target.value)}
                  className="mt-1 w-full rounded-xl border border-white/10 bg-[#131921]/60 px-4 py-3 text-sm text-white backdrop-blur-md transition outline-none placeholder:text-[#475569] focus:border-[#EEFF00]"
                  placeholder="Upper body"
                />
              </label>
              <label className="text-sm font-medium text-white">
                Description
                <textarea
                  value={templateDescription}
                  onChange={(event) =>
                    setTemplateDescription(event.target.value)
                  }
                  className="mt-1 min-h-24 w-full rounded-xl border border-white/10 bg-[#131921]/60 px-4 py-3 text-sm text-white backdrop-blur-md transition outline-none placeholder:text-[#475569] focus:border-[#EEFF00]"
                  placeholder="A balanced upper body day"
                />
              </label>

              <div className="space-y-3">
                {templateExercises.map((exercise, index) => (
                  <div
                    key={`${exercise.order}-${index}`}
                    className="rounded-xl border border-white/10 p-3"
                  >
                    <div className="mb-2 flex items-center justify-between">
                      <p className="text-sm font-medium">
                        Exercise {index + 1}
                      </p>
                      {templateExercises.length > 1 ? (
                        <button
                          type="button"
                          className="text-sm text-red-400"
                          onClick={() => removeExerciseRow(index)}
                        >
                          Remove
                        </button>
                      ) : null}
                    </div>
                    <div className="grid gap-3 sm:grid-cols-2">
                      <ExerciseSelector
                        exercises={exercises}
                        value={exercise.exerciseId}
                        onChange={(value) =>
                          updateExerciseRow(index, "exerciseId", value)
                        }
                        label="Exercise"
                        placeholder="Select exercise"
                      />
                      <label className="text-sm font-medium text-white">
                        Sets
                        <input
                          type="number"
                          min="1"
                          value={exercise.targetSets ?? ""}
                          onChange={(event) =>
                            updateExerciseRow(
                              index,
                              "targetSets",
                              Number(event.target.value),
                            )
                          }
                          className="mt-1 w-full rounded-xl border border-white/10 bg-[#131921]/60 px-4 py-3 text-sm text-white backdrop-blur-md transition outline-none placeholder:text-[#475569] focus:border-[#EEFF00]"
                        />
                      </label>
                      <label className="text-sm font-medium text-white">
                        Reps min
                        <input
                          type="number"
                          min="1"
                          value={exercise.targetRepsMin ?? ""}
                          onChange={(event) =>
                            updateExerciseRow(
                              index,
                              "targetRepsMin",
                              Number(event.target.value),
                            )
                          }
                          className="mt-1 w-full rounded-xl border border-white/10 bg-[#131921]/60 px-4 py-3 text-sm text-white backdrop-blur-md transition outline-none placeholder:text-[#475569] focus:border-[#EEFF00]"
                        />
                      </label>
                      <label className="text-sm font-medium text-white">
                        Reps max
                        <input
                          type="number"
                          min="1"
                          value={exercise.targetRepsMax ?? ""}
                          onChange={(event) =>
                            updateExerciseRow(
                              index,
                              "targetRepsMax",
                              Number(event.target.value),
                            )
                          }
                          className="mt-1 w-full rounded-xl border border-white/10 bg-[#131921]/60 px-4 py-3 text-sm text-white backdrop-blur-md transition outline-none placeholder:text-[#475569] focus:border-[#EEFF00]"
                        />
                      </label>
                    </div>
                  </div>
                ))}
              </div>

              <div className="flex flex-wrap gap-3">
                <button
                  type="button"
                  onClick={addExerciseRow}
                  className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-white/10 bg-white/5 px-5 py-2.5 text-sm font-medium text-white transition hover:bg-white/10"
                >
                  Add exercise
                </button>
                <button
                  type="submit"
                  className="glass-button-lime inline-flex cursor-pointer items-center gap-2 px-5 py-2.5 text-sm"
                >
                  Save template
                </button>
              </div>
            </form>
          </section>
        </div>

        {activeSession ? (
          <ActiveWorkoutSession
            session={activeSession}
            availableExercises={exercises}
            onRefresh={() => loadData()}
            onClose={() => setActiveSession(null)}
            onDiscard={() => discardSession(activeSession.id)}
          />
        ) : null}

        <section className="glass-card p-6">
          <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="mb-2 text-xs font-semibold tracking-widest text-[#EEFF00] uppercase">
                TEMPLATES
              </p>
              <h2 className="font-heading text-xl font-bold tracking-tight text-white">
                Existing templates
              </h2>
              <p className="mt-1 text-sm text-[#94a3b8]">
                Your current workout templates and the exercises inside them.
              </p>
            </div>
            <button
              type="button"
              onClick={() => void startBlankSession()}
              className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-white/10 bg-white/5 px-5 py-2.5 text-sm font-medium text-white transition hover:bg-white/10"
            >
              Start blank workout
            </button>
          </div>

          {templates.length === 0 ? (
            <EmptyState
              title="No templates yet"
              message="Create your first template to start logging structured workouts."
              action={{
                label: "Create a template",
                onClick: () => {
                  document
                    .getElementById("create-template-form")
                    ?.scrollIntoView({ behavior: "smooth" });
                },
              }}
            />
          ) : (
            <div className="space-y-4">
              {templates.map((template) => (
                <div
                  key={template.id}
                  className="rounded-xl border border-white/10 p-4"
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <h3 className="text-lg font-semibold">{template.name}</h3>
                      {template.description ? (
                        <p className="mt-1 text-sm text-[#94a3b8]">
                          {template.description}
                        </p>
                      ) : null}
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={() => void startSession(template.id)}
                        className="glass-button-lime inline-flex cursor-pointer items-center gap-2 px-5 py-2.5 text-sm"
                      >
                        Start workout
                      </button>
                      <button
                        type="button"
                        onClick={() => setTemplateToDelete(template)}
                        className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-red-500/30 bg-red-500/10 px-5 py-2.5 text-sm font-medium text-red-400 transition hover:bg-red-500/20"
                      >
                        Delete
                      </button>
                    </div>
                  </div>
                  <ul className="mt-4 space-y-2">
                    {template.templateExercises.map((item) => (
                      <li
                        key={item.id}
                        className="flex items-center justify-between rounded-lg bg-white/5 px-3 py-2 text-sm"
                      >
                        <span>{item.exercise.name}</span>
                        <span className="text-[#94a3b8]">
                          {item.targetSets ?? "—"} sets ·{" "}
                          {item.targetRepsMin ?? "—"}-
                          {item.targetRepsMax ?? "—"} reps
                        </span>
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>
          )}
        </section>

        <section className="glass-card mt-6 p-6">
          <div className="mb-6">
            <p className="mb-2 text-xs font-semibold tracking-widest text-[#EEFF00] uppercase">
              HISTORY
            </p>
            <h2 className="font-heading text-xl font-bold tracking-tight text-white">
              Workout history timeline
            </h2>
            <p className="mt-1 text-sm text-[#94a3b8]">
              A simple timeline of your recent training sessions.
            </p>
          </div>

          {sessions.length === 0 ? (
            <div className="rounded-xl border border-dashed border-white/10 p-6 text-sm text-[#94a3b8]">
              No workout history yet. Start your first session to build
              momentum.
            </div>
          ) : (
            <div className="space-y-4">
              {Object.entries(groupedSessions)
                .sort(([left], [right]) => right.localeCompare(left))
                .map(([day, daySessions]) => (
                  <div
                    key={day}
                    className="rounded-xl border border-white/10 p-4"
                  >
                    <div className="mb-3 flex items-center gap-2">
                      <div className="size-2.5 rounded-full bg-[#EEFF00]" />
                      <h3 className="text-sm font-semibold tracking-[0.24em] text-[#94a3b8] uppercase">
                        {formatDayLabel(day)}
                      </h3>
                    </div>
                    <div className="ml-3 space-y-3 border-l border-white/10 pl-4">
                      {daySessions.map((session) => {
                        const totalSets = session.workoutExercises.reduce(
                          (count, exercise) => count + exercise.sets.length,
                          0,
                        );
                        const totalVolume = session.workoutExercises.reduce(
                          (volume, exercise) => {
                            return (
                              volume +
                              exercise.sets.reduce((sum, set) => {
                                if (set.weightKg == null || set.reps == null) {
                                  return sum;
                                }
                                return sum + set.weightKg * set.reps;
                              }, 0)
                            );
                          },
                          0,
                        );

                        return (
                          <div
                            key={session.id}
                            className="rounded-xl bg-white/5 p-4"
                          >
                            <div className="flex flex-wrap items-start justify-between gap-3">
                              <div>
                                <h4 className="font-semibold">
                                  {session.name}
                                </h4>
                                <p className="mt-1 text-sm text-[#94a3b8]">
                                  {session.status}
                                </p>
                                {session.notes ? (
                                  <p className="mt-2 text-sm text-[#94a3b8]">
                                    {session.notes}
                                  </p>
                                ) : null}
                              </div>
                              <div className="text-sm text-[#94a3b8]">
                                <p>
                                  {session.workoutExercises.length} exercise(s)
                                </p>
                                <p>{totalSets} set(s)</p>
                                <p>{totalVolume.toFixed(1)} kg volume</p>
                              </div>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                ))}
            </div>
          )}
        </section>

        <ConfirmDialog
          open={templateToDelete !== null}
          onOpenChange={(open) => {
            if (!open) setTemplateToDelete(null);
          }}
          title="Delete this template?"
          description="This permanently removes the template and its exercise structure. This action cannot be undone."
          confirmLabel="Delete"
          onConfirm={() => {
            if (templateToDelete) {
              void deleteTemplate(templateToDelete.id);
            }
            setTemplateToDelete(null);
          }}
        />
      </div>
    </main>
  );
}
