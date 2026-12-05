"use client";

import { useCallback, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ChevronDown, Copy, Library, Pencil, Play, Share2 } from "lucide-react";

import {
  DemoThumb,
  useExerciseInfo,
} from "@/components/exercises/exercise-info";
import { ExerciseSelector } from "@/components/exercises/exercise-selector";
import { GlassSelect } from "@/components/ui/glass-select";
import { LoadingDots } from "@/components/ui/loading-dots";
import { Skeleton } from "@/components/ui/skeleton";
import { useToast } from "@/components/ui/toast";
import { EmptyState } from "@/components/ui/empty-state";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { ShareLinkDialog } from "@/components/workouts/share-link-dialog";
import { api, getApiErrorMessage } from "@/lib/api";
import { queryKeys } from "@/lib/query-keys";
import { RPE_VALUES } from "@/lib/training";
import { cn, enumLabel, toLocalDateKey, tzOffset } from "@/lib/utils";
import { formatPrescription } from "@/lib/programs";
import { useIsDemo } from "@/components/demo/use-demo-status";

/** Number inputs: blank means "not set", never 0 (which the API rejects). */
const optionalNumber = (value: string): number | undefined =>
  value.trim() === "" || !Number.isFinite(Number(value))
    ? undefined
    : Number(value);

const RPE_OPTIONS = [
  { value: "", label: "No target" },
  ...RPE_VALUES.map((rpe) => ({
    value: String(rpe),
    label: `RPE ${rpe} (${10 - rpe === 0 ? "max effort" : `${10 - rpe} left`})`,
  })),
];

type Exercise = {
  id: string;
  name: string;
  primaryMuscleGroup: string;
  category: string;
  equipment: string | null;
  instructions: string | null;
  isPublic: boolean;
  secondaryMuscles?: string[];
  demoKey?: string | null;
  videoUrl?: string | null;
};

type TemplateExercise = {
  id: string;
  order: number;
  targetSets: number | null;
  targetRepsMin: number | null;
  targetRepsMax: number | null;
  /** Decimal — arrives as a string. */
  targetRpe?: number | string | null;
  targetPercent1RM?: number | null;
  notes: string | null;
  exercise: Exercise;
};

type WorkoutTemplate = {
  id: string;
  name: string;
  description: string | null;
  /** Set while the template's share link is on. */
  shareCode?: string | null;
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

const plural = (count: number, word: string) =>
  `${count} ${word}${count === 1 ? "" : "s"}`;

type TemplateExerciseInput = {
  exerciseId: string;
  // Deliberately optional: the server renumbers template-exercise order by
  // array index, so the client never sends it (and a stored 0 from the
  // pre-P5 seed must not round-trip into a validation failure).
  order?: number;
  targetSets?: number;
  targetRepsMin?: number;
  targetRepsMax?: number;
  targetRpe?: number;
  targetPercent1RM?: number;
  notes?: string;
};

export function WorkoutWorkspace() {
  const queryClient = useQueryClient();
  const router = useRouter();
  const [exerciseName, setExerciseName] = useState("");
  const [primaryMuscleGroup, setPrimaryMuscleGroup] = useState("");
  const [exerciseCategory, setExerciseCategory] = useState("STRENGTH");
  const [exerciseEquipment, setExerciseEquipment] = useState("");
  const [templateName, setTemplateName] = useState("");
  const [templateDescription, setTemplateDescription] = useState("");
  const [templateExercises, setTemplateExercises] = useState<
    TemplateExerciseInput[]
  >([{ exerciseId: "", order: 1 }]);
  const [templateToDelete, setTemplateToDelete] =
    useState<WorkoutTemplate | null>(null);
  // An id, not a copy: the dialog reads the template from the query so the
  // link state updates in place when sharing is turned on or off.
  const isDemo = useIsDemo();
  const [templateToShareId, setTemplateToShareId] = useState<string | null>(
    null,
  );
  // When set, the create-template form is in edit mode for this template id.
  const [editingTemplateId, setEditingTemplateId] = useState<string | null>(
    null,
  );
  const toast = useToast();
  // Template cards start folded: name, buttons and a one-line summary.
  const [expanded, setExpanded] = useState<Set<string>>(() => new Set());
  const toggleExpanded = (id: string) =>
    setExpanded((current) => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  // The exercises/templates/sessions queries back every read on the page.
  // Sessions feeds the history timeline AND the resume banner (which finds the
  // live IN_PROGRESS/PAUSED session in this list to link back to
  // /workouts/active). The live session itself now lives on that page.
  const { data: exercises = [] } = useQuery<Exercise[]>({
    queryKey: queryKeys.exercises,
    queryFn: () => api.get<Exercise[]>("/api/exercises"),
  });
  const { data: templates = [], isLoading: templatesLoading } = useQuery<
    WorkoutTemplate[]
  >({
    queryKey: queryKeys.templates,
    queryFn: () => api.get<WorkoutTemplate[]>("/api/templates"),
  });
  const { data: sessions = [], isLoading: sessionsLoading } = useQuery<
    WorkoutSession[]
  >({
    queryKey: queryKeys.sessions,
    queryFn: () => api.get<WorkoutSession[]>("/api/workouts/sessions"),
    // Always re-fetch on entry. Set-level mutations on /workouts/active only
    // invalidate ["sessions", id] + ["sessions","active"] (a deliberate cheap
    // refetch), so returning here mid-session would otherwise show the cached
    // history with stale set counts/volume and a stale IN_PROGRESS/PAUSED
    // status for up to the 60s default staleness window.
    refetchOnMount: "always",
  });

  // The session list doubles as the source of truth for the resume banner: a
  // live (IN_PROGRESS/PAUSED) session means /workouts/active has something to
  // show, so give the user a way back there. Computed BEFORE the mutations
  // below so the start-guard can consult it.
  const resumeActiveSession =
    sessions.find(
      (session) =>
        session.status === "IN_PROGRESS" || session.status === "PAUSED",
    ) ?? null;

  const createExercise = useMutation({
    mutationFn: (body: {
      name: string;
      primaryMuscleGroup: string;
      category: string;
      equipment?: string;
    }) => api.post("/api/exercises", body),
    onSuccess: () => {
      setExerciseName("");
      setPrimaryMuscleGroup("");
      setExerciseCategory("STRENGTH");
      setExerciseEquipment("");
      toast.success("Exercise created.");
      queryClient.invalidateQueries({ queryKey: queryKeys.exercises });
    },
    onError: (error) =>
      toast.error(getApiErrorMessage(error, "Could not create the exercise.")),
  });

  const createTemplate = useMutation({
    mutationFn: (body: {
      name: string;
      description?: string;
      exercises: TemplateExerciseInput[];
    }) => api.post("/api/templates", body),
    onSuccess: () => {
      setTemplateName("");
      setTemplateDescription("");
      setTemplateExercises([{ exerciseId: "", order: 1 }]);
      toast.success("Template created.");
      // A routine day may now point at this template (or show a name that
      // changed), so the dashboard agenda should reflect it.
      queryClient.invalidateQueries({ queryKey: queryKeys.templates });
      queryClient.invalidateQueries({ queryKey: queryKeys.routineToday });
    },
    onError: (error) =>
      toast.error(getApiErrorMessage(error, "Could not create the template.")),
  });

  const deleteTemplate = useMutation({
    mutationFn: (templateId: string) => api.del(`/api/templates/${templateId}`),
    onSuccess: () => {
      toast.success("Template removed.");
      queryClient.invalidateQueries({ queryKey: queryKeys.templates });
      // The routines page renders the template name (denormalized into its
      // queryKeys.routines payload) and the dashboard agenda shows it too —
      // both must drop the deleted name. The server SetNulls routine-day
      // templateIds, so a stale cache would show a dangling name.
      queryClient.invalidateQueries({ queryKey: queryKeys.routineToday });
      queryClient.invalidateQueries({ queryKey: queryKeys.routines });
    },
    onError: (error) =>
      toast.error(getApiErrorMessage(error, "Could not delete the template.")),
  });

  // Edit: PUTs the create-template form's contents back to the server, which
  // transactionally replaces the template's exercises. Invalidates the same
  // keys as create/delete (a routine day may display this template's name).
  const updateTemplate = useMutation({
    mutationFn: (body: {
      id: string;
      name: string;
      description?: string;
      exercises: TemplateExerciseInput[];
    }) =>
      api.put(`/api/templates/${body.id}`, {
        name: body.name,
        description: body.description,
        exercises: body.exercises,
      }),
    onSuccess: () => {
      cancelEditingTemplate();
      toast.success("Template updated.");
      queryClient.invalidateQueries({ queryKey: queryKeys.templates });
      // The routines page day-chips render the denormalized template name from
      // its queryKeys.routines payload, so a rename must refresh that too —
      // otherwise it shows the old name until the 60s staleTime elapses.
      queryClient.invalidateQueries({ queryKey: queryKeys.routineToday });
      queryClient.invalidateQueries({ queryKey: queryKeys.routines });
    },
    onError: (error) =>
      toast.error(getApiErrorMessage(error, "Could not update the template.")),
  });

  // Duplicate: clones a template from its in-cache data (the card already has
  // everything the POST body needs, so no extra GET round-trip). Order is
  // intentionally omitted — the server renumbers by array position.
  const duplicateTemplate = useMutation({
    mutationFn: (template: WorkoutTemplate) =>
      api.post("/api/templates", {
        name: `${template.name} (copy)`,
        description: template.description ?? undefined,
        exercises: template.templateExercises.map((item) => ({
          exerciseId: item.exercise.id,
          targetSets: item.targetSets ?? undefined,
          targetRepsMin: item.targetRepsMin ?? undefined,
          targetRepsMax: item.targetRepsMax ?? undefined,
          targetRpe:
            item.targetRpe != null ? Number(item.targetRpe) : undefined,
          targetPercent1RM: item.targetPercent1RM ?? undefined,
          notes: item.notes ?? undefined,
        })),
      }),
    onSuccess: () => {
      toast.success("Template duplicated.");
      queryClient.invalidateQueries({ queryKey: queryKeys.templates });
      queryClient.invalidateQueries({ queryKey: queryKeys.routineToday });
    },
    onError: (error) =>
      toast.error(
        getApiErrorMessage(error, "Could not duplicate the template."),
      ),
  });

  const startSession = useMutation({
    mutationFn: (payload: { templateId?: string; name?: string }) =>
      api.post<WorkoutSession>(
        `/api/workouts/sessions?tz=${tzOffset()}`,
        payload,
      ),
    onSuccess: (session) => {
      // Seed the cache immediately, then refetch to confirm server truth.
      queryClient.setQueryData<WorkoutSession[]>(
        queryKeys.sessions,
        (old = []) => [session, ...old],
      );
      queryClient.invalidateQueries({ queryKey: queryKeys.sessions });
      // Hand the new workout straight to the active page. Without this it
      // found the cached "no active workout" from last time and showed that
      // empty state until its refetch came back.
      queryClient.setQueryData(queryKeys.activeSession, session);
      toast.success(`Started ${session.name}.`);
      // Finish and discard go to the dashboard from there.
      router.push("/workouts/active");
    },
    onError: (error) =>
      toast.error(getApiErrorMessage(error, "Could not start the workout.")),
  });

  // Only one workout can be live at a time (the resume banner + active page
  // assume that). If the user tries to start another while one exists, tell
  // them how to resolve it instead of silently stranding the older session.
  const handleStartSession = useCallback(
    (payload: { templateId?: string; name?: string }) => {
      if (resumeActiveSession) {
        toast.error(
          "Finish or discard your active workout before starting a new one.",
        );
        return;
      }
      startSession.mutate(payload);
    },
    [resumeActiveSession, startSession, toast],
  );

  const addExerciseRow = () => {
    setTemplateExercises((current) => [
      ...current,
      { exerciseId: "", order: current.length + 1 },
    ]);
  };

  const updateExerciseRow = (
    index: number,
    field: keyof TemplateExerciseInput,
    value: string | number | undefined,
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

  const handleCreateExercise = (event: React.FormEvent) => {
    event.preventDefault();
    createExercise.mutate({
      name: exerciseName,
      primaryMuscleGroup,
      category: exerciseCategory,
      equipment: exerciseEquipment || undefined,
    });
  };

  const handleCreateTemplate = (event: React.FormEvent) => {
    event.preventDefault();
    const body = {
      name: templateName,
      description: templateDescription || undefined,
      // Order is server-renumbered by array position, so it is deliberately
      // not sent (and a stored 0 from the pre-P5 seed must not round-trip).
      exercises: templateExercises
        .filter((exercise) => exercise.exerciseId)
        .map((exercise) => ({
          exerciseId: exercise.exerciseId,
          targetSets: exercise.targetSets,
          targetRepsMin: exercise.targetRepsMin,
          targetRepsMax: exercise.targetRepsMax,
          targetRpe: exercise.targetRpe,
          targetPercent1RM: exercise.targetPercent1RM,
          notes: exercise.notes,
        })),
    };
    if (editingTemplateId) {
      updateTemplate.mutate({ id: editingTemplateId, ...body });
    } else {
      createTemplate.mutate(body);
    }
  };

  // Load a template into the create-form (which becomes an edit form) and
  // scroll to it. Exercise rows are filled from `item.exercise.id` — the
  // nested exercise object is a link, not an id.
  const startEditingTemplate = (template: WorkoutTemplate) => {
    setEditingTemplateId(template.id);
    setTemplateName(template.name);
    setTemplateDescription(template.description ?? "");
    setTemplateExercises(
      template.templateExercises.map((item) => ({
        exerciseId: item.exercise.id,
        order: item.order,
        targetSets: item.targetSets ?? undefined,
        targetRepsMin: item.targetRepsMin ?? undefined,
        targetRepsMax: item.targetRepsMax ?? undefined,
        targetRpe: item.targetRpe != null ? Number(item.targetRpe) : undefined,
        targetPercent1RM: item.targetPercent1RM ?? undefined,
        notes: item.notes ?? undefined,
      })),
    );
    document
      .getElementById("create-template-form")
      ?.scrollIntoView({ behavior: "smooth" });
  };

  const cancelEditingTemplate = () => {
    setEditingTemplateId(null);
    setTemplateName("");
    setTemplateDescription("");
    setTemplateExercises([{ exerciseId: "", order: 1 }]);
  };

  const groupedSessions = sessions.reduce<Record<string, WorkoutSession[]>>(
    (groups, session) => {
      const dateKey = toLocalDateKey(
        session.startedAt ? new Date(session.startedAt) : new Date(),
      );

      if (!groups[dateKey]) {
        groups[dateKey] = [];
      }

      groups[dateKey].push(session);
      return groups;
    },
    {},
  );

  const formatDayLabel = (value: string) => {
    // "YYYY-MM-DD" alone parses as UTC midnight; read it as a local day.
    const date = new Date(`${value}T00:00:00`);
    return date.toLocaleDateString(undefined, {
      month: "short",
      day: "numeric",
      year: "numeric",
    });
  };

  return (
    <main className="min-h-dvh bg-[#0a0c10] pb-28">
      <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6 lg:px-8">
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

        {/* The active session moved to /workouts/active — surface a way back in
            when one exists so a user landing here mid-session isn't stranded. */}
        {resumeActiveSession ? (
          <Link
            href="/workouts/active"
            className="mb-6 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#eeff00]/30 bg-[#eeff00]/10 p-4 transition hover:bg-[#eeff00]/15"
          >
            <div className="flex items-center gap-3">
              <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-[#eeff00]/15 text-[#eeff00]">
                <Play className="h-5 w-5 fill-current" />
              </span>
              <div>
                <p className="text-sm font-semibold text-white">
                  {resumeActiveSession.name} — in progress
                </p>
                <p className="text-xs text-[#94a3b8]">
                  Resume this workout to keep logging sets.
                </p>
              </div>
            </div>
            <span className="text-sm font-medium text-[#eeff00]">Resume →</span>
          </Link>
        ) : null}

        <Link
          href="/workouts/programs"
          className="mb-6 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-white/10 bg-[#131921]/60 p-4 transition hover:border-[#eeff00]/30"
        >
          <div className="flex items-center gap-3">
            <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-[#eeff00]/15 text-[#eeff00]">
              <Library className="h-5 w-5" />
            </span>
            <div>
              <p className="text-sm font-semibold text-white">Programs</p>
              <p className="text-xs text-[#94a3b8]">
                Ready-made weekly plans: Push/Pull/Legs, Upper/Lower, 5×5 and
                more.
              </p>
            </div>
          </div>
          <span className="text-sm font-medium text-[#eeff00]">Browse →</span>
        </Link>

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
                    className="mt-1 w-full rounded-xl border border-white/10 bg-[#131921]/60 px-4 py-3 text-sm text-white transition outline-none placeholder:text-[#475569] focus:border-[#EEFF00]"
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
                    className="mt-1 w-full rounded-xl border border-white/10 bg-[#131921]/60 px-4 py-3 text-sm text-white transition outline-none placeholder:text-[#475569] focus:border-[#EEFF00]"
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
                    className="mt-1 w-full rounded-xl border border-white/10 bg-[#131921]/60 px-4 py-3 text-sm text-white transition outline-none placeholder:text-[#475569] focus:border-[#EEFF00]"
                    placeholder="Barbell"
                  />
                </label>
              </div>
              <button
                type="submit"
                disabled={createExercise.isPending}
                aria-busy={createExercise.isPending}
                aria-label="Save exercise"
                className="glass-button-lime inline-flex cursor-pointer items-center gap-2 px-5 py-2.5 text-sm disabled:cursor-not-allowed disabled:opacity-60"
              >
                {createExercise.isPending ? <LoadingDots /> : "Save exercise"}
              </button>
            </form>
          </section>

          <section id="create-template-form" className="glass-card mb-6 p-6">
            <div className="mb-6 flex flex-wrap items-start justify-between gap-3">
              <div>
                <p className="mb-2 text-xs font-semibold tracking-widest text-[#EEFF00] uppercase">
                  {editingTemplateId ? "EDIT TEMPLATE" : "CREATE TEMPLATE"}
                </p>
                <h2 className="font-heading text-xl font-bold tracking-tight text-white">
                  {editingTemplateId
                    ? "Edit workout template"
                    : "Create workout template"}
                </h2>
                <p className="mt-1 text-sm text-[#94a3b8]">
                  {editingTemplateId
                    ? "Adjust the exercises, sets, or rep targets — then save."
                    : "Build a repeatable workout structure from your exercise library."}
                </p>
              </div>
              {editingTemplateId ? (
                <button
                  type="button"
                  onClick={cancelEditingTemplate}
                  className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-white/10 bg-white/5 px-4 py-2 text-sm font-medium text-white transition hover:bg-white/10"
                >
                  Cancel edit
                </button>
              ) : null}
            </div>
            <form className="space-y-4" onSubmit={handleCreateTemplate}>
              <label className="block text-sm font-medium text-white">
                Template name
                <input
                  value={templateName}
                  onChange={(event) => setTemplateName(event.target.value)}
                  className="mt-1 w-full rounded-xl border border-white/10 bg-[#131921]/60 px-4 py-3 text-sm text-white transition outline-none placeholder:text-[#475569] focus:border-[#EEFF00]"
                  placeholder="Upper body"
                />
              </label>
              <label className="block text-sm font-medium text-white">
                Description
                <textarea
                  value={templateDescription}
                  onChange={(event) =>
                    setTemplateDescription(event.target.value)
                  }
                  className="mt-1 min-h-24 w-full rounded-xl border border-white/10 bg-[#131921]/60 px-4 py-3 text-sm text-white transition outline-none placeholder:text-[#475569] focus:border-[#EEFF00]"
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
                          className="cursor-pointer rounded-lg px-2 py-1 text-sm text-red-400 transition hover:bg-red-500/10"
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
                              optionalNumber(event.target.value),
                            )
                          }
                          className="mt-1 w-full rounded-xl border border-white/10 bg-[#131921]/60 px-4 py-3 text-sm text-white transition outline-none placeholder:text-[#475569] focus:border-[#EEFF00]"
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
                              optionalNumber(event.target.value),
                            )
                          }
                          className="mt-1 w-full rounded-xl border border-white/10 bg-[#131921]/60 px-4 py-3 text-sm text-white transition outline-none placeholder:text-[#475569] focus:border-[#EEFF00]"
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
                              optionalNumber(event.target.value),
                            )
                          }
                          className="mt-1 w-full rounded-xl border border-white/10 bg-[#131921]/60 px-4 py-3 text-sm text-white transition outline-none placeholder:text-[#475569] focus:border-[#EEFF00]"
                        />
                      </label>
                      <label className="text-sm font-medium text-white">
                        Effort (RPE)
                        <GlassSelect
                          value={
                            exercise.targetRpe !== undefined
                              ? String(exercise.targetRpe)
                              : ""
                          }
                          onChange={(value) =>
                            updateExerciseRow(
                              index,
                              "targetRpe",
                              optionalNumber(value),
                            )
                          }
                          options={RPE_OPTIONS}
                          className="mt-1"
                        />
                      </label>
                      <label className="text-sm font-medium text-white">
                        Load as % of max{" "}
                        <span className="font-normal text-[#94a3b8]">
                          · optional
                        </span>
                        <input
                          type="number"
                          min="30"
                          max="100"
                          placeholder="e.g. 75"
                          value={exercise.targetPercent1RM ?? ""}
                          onChange={(event) =>
                            updateExerciseRow(
                              index,
                              "targetPercent1RM",
                              optionalNumber(event.target.value),
                            )
                          }
                          className="mt-1 w-full rounded-xl border border-white/10 bg-[#131921]/60 px-4 py-3 text-sm text-white transition outline-none placeholder:text-[#475569] focus:border-[#EEFF00]"
                        />
                        <span className="mt-1 block text-xs font-normal text-[#94a3b8]">
                          Turned into kg from your best lift of the last 8 weeks
                          when the workout starts.
                        </span>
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
                  disabled={
                    createTemplate.isPending || updateTemplate.isPending
                  }
                  aria-busy={
                    createTemplate.isPending || updateTemplate.isPending
                  }
                  aria-label={
                    editingTemplateId ? "Save changes" : "Save template"
                  }
                  className="glass-button-lime inline-flex cursor-pointer items-center gap-2 px-5 py-2.5 text-sm disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {createTemplate.isPending || updateTemplate.isPending ? (
                    <LoadingDots />
                  ) : editingTemplateId ? (
                    "Save changes"
                  ) : (
                    "Save template"
                  )}
                </button>
              </div>
            </form>
          </section>
        </div>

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
              onClick={() => handleStartSession({ name: "Quick workout" })}
              disabled={startSession.isPending}
              aria-busy={startSession.isPending}
              aria-label="Start blank workout"
              className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-white/10 bg-white/5 px-5 py-2.5 text-sm font-medium text-white transition hover:bg-white/10 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {startSession.isPending && !startSession.variables?.templateId ? (
                <LoadingDots />
              ) : (
                "Start blank workout"
              )}
            </button>
          </div>

          {templatesLoading ? (
            <div className="space-y-4" aria-busy aria-label="Loading templates">
              {[0, 1].map((i) => (
                <div key={i} className="rounded-xl border border-white/10 p-4">
                  <Skeleton className="h-6 w-44" />
                  <Skeleton className="mt-2 h-4 w-64 max-w-full" />
                  <div className="mt-4 flex flex-wrap gap-2">
                    <Skeleton className="h-10 w-32" />
                    <Skeleton className="h-10 w-20" />
                    <Skeleton className="h-10 w-24" />
                  </div>
                  <Skeleton className="mt-4 h-11 w-full" />
                </div>
              ))}
            </div>
          ) : templates.length === 0 ? (
            <EmptyState
              title="No templates yet"
              message="Start from a ready-made program, or build your own with the form above."
              action={{
                label: "Browse programs",
                onClick: () => router.push("/workouts/programs"),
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
                    <div className="min-w-0">
                      <h3 className="font-heading text-lg font-bold tracking-tight break-words text-white">
                        {template.name}
                      </h3>
                      {template.description ? (
                        <p className="mt-1 text-sm text-[#94a3b8]">
                          {template.description}
                        </p>
                      ) : null}
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={() =>
                          handleStartSession({ templateId: template.id })
                        }
                        disabled={startSession.isPending}
                        aria-busy={startSession.isPending}
                        aria-label="Start workout"
                        className="glass-button-lime inline-flex cursor-pointer items-center gap-2 px-5 py-2.5 text-sm disabled:cursor-not-allowed disabled:opacity-60"
                      >
                        {/* Only the card that was tapped shows the spinner. */}
                        {startSession.isPending &&
                        startSession.variables?.templateId === template.id ? (
                          <LoadingDots />
                        ) : (
                          "Start workout"
                        )}
                      </button>
                      <button
                        type="button"
                        onClick={() => startEditingTemplate(template)}
                        className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-white/10 bg-white/5 px-4 py-2.5 text-sm font-medium text-white transition hover:bg-white/10"
                      >
                        <Pencil className="h-4 w-4" />
                        Edit
                      </button>
                      <button
                        type="button"
                        onClick={() => duplicateTemplate.mutate(template)}
                        disabled={duplicateTemplate.isPending}
                        aria-busy={duplicateTemplate.isPending}
                        aria-label="Duplicate template"
                        className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-white/10 bg-white/5 px-4 py-2.5 text-sm font-medium text-white transition hover:bg-white/10 disabled:cursor-not-allowed disabled:opacity-50"
                      >
                        {duplicateTemplate.isPending &&
                        duplicateTemplate.variables?.id === template.id ? (
                          <LoadingDots />
                        ) : (
                          <>
                            <Copy className="h-4 w-4" />
                            Duplicate
                          </>
                        )}
                      </button>
                      {/* Share links are off in the demo (the API refuses too). */}
                      {!isDemo && (
                        <button
                          type="button"
                          onClick={() => setTemplateToShareId(template.id)}
                          aria-label="Share template"
                          className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-white/10 bg-white/5 px-4 py-2.5 text-sm font-medium text-white transition hover:bg-white/10"
                        >
                          <Share2 className="h-4 w-4" />
                          {template.shareCode ? "Shared" : "Share"}
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => setTemplateToDelete(template)}
                        className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-red-500/30 bg-red-500/10 px-5 py-2.5 text-sm font-medium text-red-400 transition hover:bg-red-500/20"
                      >
                        Delete
                      </button>
                    </div>
                  </div>
                  <TemplateExercises
                    template={template}
                    open={expanded.has(template.id)}
                    onToggle={() => toggleExpanded(template.id)}
                  />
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

          {sessionsLoading ? (
            <div className="space-y-4" aria-busy aria-label="Loading history">
              {[0, 1].map((i) => (
                <div key={i} className="rounded-xl border border-white/10 p-4">
                  <Skeleton className="h-4 w-28" />
                  <div className="mt-3 ml-3 border-l border-white/10 pl-4">
                    <Skeleton className="h-20 w-full" />
                  </div>
                </div>
              ))}
            </div>
          ) : sessions.length === 0 ? (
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
                                return (
                                  sum +
                                  Math.max(0, Number(set.weightKg)) * set.reps
                                );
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
                                  {session.status === "CANCELED"
                                    ? "Discarded"
                                    : enumLabel(session.status)}
                                </p>
                                {session.notes ? (
                                  <p className="mt-2 text-sm text-[#94a3b8]">
                                    {session.notes}
                                  </p>
                                ) : null}
                              </div>
                              <div className="text-sm text-[#94a3b8] tabular-nums sm:text-right">
                                <p>
                                  {plural(
                                    session.workoutExercises.length,
                                    "exercise",
                                  )}
                                </p>
                                <p>{plural(totalSets, "set")}</p>
                                <p>
                                  {Math.round(totalVolume).toLocaleString()} kg
                                  volume
                                </p>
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

        <ShareLinkDialog
          kind="template"
          item={templates.find((t) => t.id === templateToShareId) ?? null}
          onOpenChange={(open) => {
            if (!open) setTemplateToShareId(null);
          }}
        />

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
              deleteTemplate.mutate(templateToDelete.id);
            }
            setTemplateToDelete(null);
          }}
        />
      </div>
    </main>
  );
}

/**
 * A template's exercises, folded to a one-line summary ("6 exercises · Bench
 * Press, …") until tapped. Animates height by moving the grid row from 0fr to
 * 1fr; `inert` keeps folded rows out of the tab order.
 */
function TemplateExercises({
  template,
  open,
  onToggle,
}: {
  template: WorkoutTemplate;
  open: boolean;
  onToggle: () => void;
}) {
  const showExerciseInfo = useExerciseInfo();
  const names = template.templateExercises.map((item) => item.exercise.name);
  const count = names.length;
  const listId = `template-${template.id}-exercises`;

  return (
    <>
      <button
        type="button"
        onClick={onToggle}
        aria-expanded={open}
        aria-controls={listId}
        className="mt-4 flex w-full cursor-pointer items-center gap-3 rounded-lg bg-white/5 px-3 py-2.5 text-left text-sm transition hover:bg-white/10"
      >
        <span className="shrink-0 font-semibold text-white">
          {count} {count === 1 ? "exercise" : "exercises"}
        </span>
        <span className="min-w-0 flex-1 truncate text-[#94a3b8]">
          {open
            ? ""
            : names.slice(0, 3).join(", ") +
              (count > 3 ? ` +${count - 3}` : "")}
        </span>
        <ChevronDown
          aria-hidden
          className={cn(
            "h-4 w-4 shrink-0 text-[#94a3b8] transition-transform duration-300",
            open && "rotate-180",
          )}
        />
      </button>
      <div
        id={listId}
        inert={!open || undefined}
        className={cn(
          "grid transition-[grid-template-rows] duration-300 ease-out",
          open ? "grid-rows-[1fr]" : "grid-rows-[0fr]",
        )}
      >
        <div className="min-h-0 overflow-hidden">
          <ul className="space-y-2 pt-2">
            {template.templateExercises.map((item) => (
              <li
                key={item.id}
                className="flex items-center justify-between gap-3 rounded-lg bg-white/5 px-3 py-2 text-sm"
              >
                <button
                  type="button"
                  onClick={() => showExerciseInfo(item.exercise)}
                  className="flex min-w-0 cursor-pointer items-center gap-2.5 text-left transition hover:text-[#eeff00]"
                >
                  <DemoThumb exercise={item.exercise} className="size-8" />
                  <span className="min-w-0">{item.exercise.name}</span>
                </button>
                <span className="shrink-0 text-right text-xs text-[#94a3b8] tabular-nums">
                  {formatPrescription({
                    sets: item.targetSets,
                    reps: [item.targetRepsMin, item.targetRepsMax],
                    rpe: item.targetRpe != null ? Number(item.targetRpe) : null,
                    percent1RM: item.targetPercent1RM,
                  })}
                </span>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </>
  );
}
