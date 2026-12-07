"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { motion } from "framer-motion";
import {
  Check,
  ChevronDown,
  CircleHelp,
  CloudOff,
  Flag,
  Loader2,
  Menu,
  Pause,
  Pencil,
  Play,
  Plus,
  Sun,
  Trash2,
  X,
} from "lucide-react";

import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { GlassSelectSearchable } from "@/components/ui/glass-select-searchable";
import { LoadingDots } from "@/components/ui/loading-dots";
import { useToast } from "@/components/ui/toast";
import { api, getApiErrorMessage } from "@/lib/api";
import { queryKeys } from "@/lib/query-keys";
import {
  addToOutbox,
  clearInFlight,
  isRetryableSyncError,
  markInFlight,
  outboxBody,
  outboxIdle,
  removeFromOutbox,
  useOutbox,
  type OutboxEntry,
} from "@/lib/set-outbox";
import { demoFrameUrl, demoKeyFor, hasDemoPhotos } from "@/lib/exercise-demos";
import { buildSetUpdatePayload } from "@/lib/training";
import { cn, toLocalDateKey } from "@/lib/utils";
import {
  defaultSetValues,
  formatElapsed,
  formatKg,
  parseNumber,
  stepReps,
  stepWeight,
  upcomingPlannedSets,
  type LoggedValues,
} from "@/lib/workout-logging";
import { useExerciseInfo } from "@/components/exercises/exercise-info";
import { useMobileNav } from "@/components/navigation/mobile-nav";
import { FormCue } from "@/components/workouts/form-cue";
import { RpePicker } from "@/components/workouts/rpe-picker";
import { NextSetSuggestion } from "@/components/workouts/next-set-suggestion";
import { NumberStepper } from "@/components/workouts/number-stepper";
import { RestTimerBar, useRestTimer } from "@/components/workouts/rest-timer";
import { useOutboxOwner } from "@/components/workouts/set-outbox-sync";
import { useWakeLock } from "@/components/workouts/use-wake-lock";
import {
  decideForInjuries,
  REGION_LABELS,
  type InjuryRegion,
} from "@/lib/injuries";

type Num = number | string | null | undefined;

/** Decimal-or-number from the API → number | null. */
const num = (value: Num): number | null => {
  if (value === null || value === undefined || value === "") return null;
  const n = Number(value);
  return Number.isFinite(n) ? n : null;
};

type WorkoutSet = {
  id: string;
  order: number;
  weightKg: Num;
  reps: number | null;
  notes: string | null;
  /** Prisma Decimal — arrives as a string in JSON. */
  rpe?: Num;
  /** Shown instantly, still syncing to the server. */
  pending?: boolean;
  /** Phone-generated id (see the idempotent set POST). */
  clientId?: string | null;
};

type WorkoutExercise = {
  id: string;
  order: number;
  notes: string | null;
  targetSets: number | null;
  /** Plan copied from the template at workout start (Decimals arrive as strings). */
  targetRepsMin?: number | null;
  targetRepsMax?: number | null;
  targetRpe?: Num;
  targetWeightKg?: Num;
  targetBasisE1rm?: Num;
  /** Set when the injury profile swapped the template's exercise. */
  swappedFromName?: string | null;
  swapRegion?: InjuryRegion | null;
  exercise: {
    id: string;
    name: string;
    equipment?: string | null;
    primaryMuscleGroup?: string | null;
    secondaryMuscles?: string[] | null;
    demoKey?: string | null;
    videoUrl?: string | null;
    isPublic?: boolean;
  };
  sets: WorkoutSet[];
};

type WorkoutSession = {
  id: string;
  name: string;
  status: string;
  notes: string | null;
  startedAt?: string;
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
  /** The query key holding this session (the page's ["sessions","active"]).
   *  Logged sets are written straight into it, so the screen never waits on
   *  a refetch. */
  refreshKey?: readonly unknown[];
};

type PreviousPerformance = {
  sets: Array<{ weightKg: Num; reps: number | null; order: number }>;
  sessionName: string | null;
  completedAt: string | null;
};

const toValues = (
  sets: Array<{ weightKg: Num; reps: number | null }>,
): LoggedValues[] =>
  sets.map((s) => ({ weightKg: num(s.weightKg), reps: s.reps }));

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
  const cacheKey = refreshKey ?? queryKeys.session(session.id);
  const logKey = ["log-set", session.id] as const;

  const [selectedExerciseId, setSelectedExerciseId] = useState(
    session.workoutExercises[0]?.id ?? "",
  );
  // Typed/stepped values per exercise, so switching exercises (whatever
  // equipment is free) and coming back keeps what you had.
  const [drafts, setDrafts] = useState<
    Record<string, { weight: string; reps: string }>
  >({});
  const [pendingRpe, setPendingRpe] = useState<number | null>(null);
  const [pendingNotes, setPendingNotes] = useState("");
  const [showNote, setShowNote] = useState(false);
  // After "Log set", bring the next set's editor to the middle of the screen.
  // Done after the re-render (the new done row pushes the editor down).
  const currentSetRef = useRef<HTMLLIElement>(null);
  const centerNextSet = useRef(false);
  const [addOpen, setAddOpen] = useState(session.workoutExercises.length === 0);
  const [selectedExerciseToAddId, setSelectedExerciseToAddId] = useState("");
  const [editingSetId, setEditingSetId] = useState<string | null>(null);
  const [editWeight, setEditWeight] = useState("");
  const [editReps, setEditReps] = useState("");
  const [editNotes, setEditNotes] = useState("");
  const [editRpe, setEditRpe] = useState<number | null>(null);
  const [pendingDeleteSetId, setPendingDeleteSetId] = useState<string | null>(
    null,
  );
  // Removing an exercise with logged sets asks first; an empty one goes
  // straight away (usually a mis-tap in the picker).
  const [confirmRemoveOpen, setConfirmRemoveOpen] = useState(false);
  const [sessionNotes, setSessionNotes] = useState(session.notes ?? "");
  const [online, setOnline] = useState(true);
  const [now, setNow] = useState(() => Date.now());

  const rest = useRestTimer(session.id);
  const showExerciseInfo = useExerciseInfo();
  const { open: menuOpen, setOpen: setMenuOpen } = useMobileNav();

  // Warm the cache with today's demo photos, so "How to" opens instantly
  // mid-set even on a weak gym signal (the service worker keeps them).
  const demoKeys = session.workoutExercises
    .map((we) => demoKeyFor(we.exercise))
    .filter(hasDemoPhotos)
    .join(",");
  useEffect(() => {
    for (const key of demoKeys.split(",").filter(Boolean)) {
      for (const frame of [0, 1] as const) {
        const image = new window.Image();
        image.src = demoFrameUrl(key, frame);
      }
    }
  }, [demoKeys]);
  const wake = useWakeLock(session.status === "IN_PROGRESS");
  // Sets not yet confirmed by the server, kept on the phone (see
  // set-outbox.ts) so closing the app with no signal can't lose them.
  const outboxOwner = useOutboxOwner();
  const outbox = useOutbox();
  const unsynced = useMemo(
    () => outbox.filter((e) => e.sessionId === session.id),
    [outbox, session.id],
  );
  const syncing = unsynced.length;

  // Sync the server's saved notes into the draft only when the saved value
  // changes (a refetch must not wipe notes being typed).
  useEffect(() => {
    setSessionNotes(session.notes ?? "");
  }, [session.notes]);

  useEffect(() => {
    setSelectedExerciseId(
      (current) =>
        (session.workoutExercises.some((e) => e.id === current) && current) ||
        session.workoutExercises[0]?.id ||
        "",
    );
  }, [session.workoutExercises]);

  useEffect(() => {
    setSelectedExerciseToAddId((current) =>
      current && availableExercises.some((e) => e.id === current)
        ? current
        : (availableExercises[0]?.id ?? ""),
    );
  }, [availableExercises]);

  useEffect(() => {
    const update = () => setOnline(navigator.onLine);
    update();
    window.addEventListener("online", update);
    window.addEventListener("offline", update);
    const tick = setInterval(() => setNow(Date.now()), 1000);
    return () => {
      window.removeEventListener("online", update);
      window.removeEventListener("offline", update);
      clearInterval(tick);
    };
  }, []);

  // Sets still waiting to sync, from the outbox. Merged into whatever the
  // server last returned, so a refetch while offline — or reopening the app
  // later — can't make a logged set vanish (matched by clientId, never
  // doubled).
  const workoutExercises = useMemo(
    () =>
      session.workoutExercises.map((we) => {
        const known = new Set(
          we.sets.flatMap((s) => [
            s.id,
            s.clientId ? `temp:${s.clientId}` : "",
          ]),
        );
        const missing = unsynced.filter(
          (p) =>
            p.workoutExerciseId === we.id && !known.has(`temp:${p.clientId}`),
        );
        if (missing.length === 0) return we;
        const maxOrder = Math.max(0, ...we.sets.map((s) => s.order));
        return {
          ...we,
          sets: [
            ...we.sets,
            ...missing.map((p, i) => ({
              id: `temp:${p.clientId}`,
              clientId: p.clientId,
              order: maxOrder + i + 1,
              weightKg: p.weightKg ?? null,
              reps: p.reps ?? null,
              rpe: p.rpe ?? null,
              notes: p.notes ?? null,
              pending: true,
            })),
          ],
        };
      }),
    [session.workoutExercises, unsynced],
  );

  const selectedExercise = workoutExercises.find(
    (e) => e.id === selectedExerciseId,
  );

  // The switcher lists what's left first; an exercise moves to the end once
  // its planned sets are done. Original order within each group, and an
  // exercise without a set target never counts as done.
  const sliderOrder = useMemo(() => {
    const complete = (we: (typeof workoutExercises)[number]) =>
      Boolean(we.targetSets) && we.sets.length >= we.targetSets!;
    return [
      ...workoutExercises.filter((we) => !complete(we)),
      ...workoutExercises.filter(complete),
    ];
  }, [workoutExercises]);
  const sliderKey = sliderOrder.map((we) => we.id).join(",");

  // Keep the selected chip in view when it moves (finishing the current
  // exercise sends it to the end). Scrolls only the slider, never the page,
  // so it can't interrupt the scroll to the next set.
  const sliderRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const slider = sliderRef.current;
    const chip = slider?.querySelector<HTMLElement>(
      `[data-exercise-id="${selectedExerciseId}"]`,
    );
    if (!slider || !chip) return;
    const left = chip.offsetLeft;
    const right = left + chip.offsetWidth;
    if (
      left >= slider.scrollLeft &&
      right <= slider.scrollLeft + slider.clientWidth
    ) {
      return;
    }
    const reduceMotion = window.matchMedia(
      "(prefers-reduced-motion: reduce)",
    ).matches;
    slider.scrollTo({
      left: Math.max(0, left - 16),
      behavior: reduceMotion ? "auto" : "smooth",
    });
  }, [selectedExerciseId, sliderKey]);

  const { data: previousPerformance } = useQuery<PreviousPerformance>({
    queryKey: queryKeys.previousPerformance(
      selectedExercise?.exercise.id ?? "",
    ),
    queryFn: () =>
      api.get<PreviousPerformance>(
        `/api/workouts/exercises/${selectedExercise?.exercise.id}/previous`,
      ),
    enabled: Boolean(selectedExercise?.exercise.id),
    staleTime: 10 * 60 * 1000,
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
    let totalSets = 0;
    let totalVolume = 0;
    for (const exercise of workoutExercises) {
      totalSets += exercise.sets.length;
      for (const set of exercise.sets) {
        const w = num(set.weightKg);
        if (w !== null && set.reps !== null)
          totalVolume += Math.max(0, w) * set.reps;
      }
    }
    return { totalSets, totalVolume, exerciseCount: workoutExercises.length };
  }, [workoutExercises]);

  // ── The values in the current-set editor ──
  const previousValues = toValues(previousPerformance?.sets ?? []);
  const loggedValues = toValues(selectedExercise?.sets ?? []);
  const plan = {
    targetSets: selectedExercise?.targetSets ?? null,
    targetRepsMin: selectedExercise?.targetRepsMin ?? null,
    targetRepsMax: selectedExercise?.targetRepsMax ?? null,
    targetWeightKg: num(selectedExercise?.targetWeightKg),
  };
  const defaults = defaultSetValues({
    index: loggedValues.length,
    logged: loggedValues,
    previous: previousValues,
    plan,
  });
  const draft = selectedExercise ? drafts[selectedExercise.id] : undefined;
  const weightText =
    draft?.weight ??
    (defaults.weightKg === null ? "" : formatKg(defaults.weightKg));
  const repsText =
    draft?.reps ?? (defaults.reps === null ? "" : String(defaults.reps));
  const setDraft = (patch: Partial<{ weight: string; reps: string }>) => {
    if (!selectedExercise) return;
    setDrafts((all) => ({
      ...all,
      // First edit freezes the shown defaults into a draft, then applies the patch.
      [selectedExercise.id]: {
        ...(all[selectedExercise.id] ?? { weight: weightText, reps: repsText }),
        ...patch,
      },
    }));
  };

  // ── Cache helpers: write sets straight into the session the page shows ──
  const patchSession = (fn: (s: WorkoutSession) => WorkoutSession) =>
    queryClient.setQueryData<WorkoutSession | null>(cacheKey, (old) =>
      old ? fn(old) : old,
    );
  const patchExerciseSets = (
    workoutExerciseId: string,
    fn: (sets: WorkoutSet[]) => WorkoutSet[],
  ) =>
    patchSession((s) => ({
      ...s,
      workoutExercises: s.workoutExercises.map((we) =>
        we.id === workoutExerciseId ? { ...we, sets: fn(we.sets) } : we,
      ),
    }));

  const refreshSession = () => {
    void queryClient.invalidateQueries({ queryKey: cacheKey });
  };

  /**
   * Instant logging. The set is already on screen (written to the cache by
   * the tap handler) and the rest timer is running; this only syncs it.
   * Same-scope mutations run one at a time, in tap order, so set numbers stay
   * in order; on a bad connection they retry with backoff, and while offline
   * they wait and resume when the phone is back online. The clientId makes a
   * retry after a lost reply return the saved set instead of a duplicate.
   *
   * The tap also wrote the set to the outbox, which outlives this screen: if
   * the app is closed first, <SetOutboxSync /> sends it on the next visit.
   */
  const logSetMutation = useMutation({
    mutationKey: logKey,
    scope: { id: `log-sets-${session.id}` },
    networkMode: "offlineFirst",
    retry: (failureCount, error) =>
      failureCount < 6 && isRetryableSyncError(error),
    retryDelay: (attempt) => Math.min(1000 * 2 ** attempt, 15_000),
    mutationFn: async (entry: OutboxEntry) => {
      // Sets left over from an earlier visit go first, so the order holds.
      await outboxIdle();
      return api.post<WorkoutSet>(
        `/api/workouts/exercises/${entry.workoutExerciseId}/sets`,
        outboxBody(entry),
      );
    },
    onSuccess: (saved, payload) => {
      patchExerciseSets(payload.workoutExerciseId, (sets) => {
        const tempId = `temp:${payload.clientId}`;
        if (sets.some((s) => s.id === tempId)) {
          return sets.map((s) => (s.id === tempId ? saved : s));
        }
        // A refetch dropped the temp row meanwhile; add the real one once.
        return sets.some((s) => s.id === saved.id) ? sets : [...sets, saved];
      });
      removeFromOutbox(payload.clientId);
    },
    onError: (error, payload) => {
      if (isRetryableSyncError(error)) {
        // Still on the phone: the outbox keeps trying in the background.
        toast.error(
          "Couldn't reach the server. The set is saved on this phone and will sync automatically.",
        );
        return;
      }
      removeFromOutbox(payload.clientId);
      patchExerciseSets(payload.workoutExerciseId, (sets) =>
        sets.filter((s) => s.id !== `temp:${payload.clientId}`),
      );
      toast.error(
        getApiErrorMessage(error, "A set couldn't be saved. Log it again."),
      );
    },
    onSettled: (_data, _error, payload) => clearInFlight(payload.clientId),
  });

  const logSet = () => {
    if (!selectedExercise) return;
    const weightKg = parseNumber(weightText);
    const reps = parseNumber(repsText);
    if (weightText.trim() !== "" && weightKg === null) {
      toast.error("Weight must be a number.");
      return;
    }
    if (
      repsText.trim() !== "" &&
      (reps === null || !Number.isInteger(reps) || reps < 1)
    ) {
      toast.error("Reps must be a whole number.");
      return;
    }

    const clientId = crypto.randomUUID();
    const maxOrder = Math.max(0, ...selectedExercise.sets.map((s) => s.order));
    patchExerciseSets(selectedExercise.id, (sets) => [
      ...sets,
      {
        id: `temp:${clientId}`,
        clientId,
        order: maxOrder + 1,
        weightKg,
        reps,
        rpe: pendingRpe,
        notes: pendingNotes.trim() || null,
        pending: true,
      },
    ]);
    // Keep the numbers for the next set — a repeat is one tap.
    setDraft({ weight: weightText, reps: repsText });
    setPendingRpe(null);
    setPendingNotes("");
    setShowNote(false);
    rest.start(selectedExercise.exercise.id, selectedExercise.exercise.name);
    centerNextSet.current = true;

    const entry: OutboxEntry = {
      clientId,
      ownerId: outboxOwner,
      sessionId: session.id,
      workoutExerciseId: selectedExercise.id,
      weightKg: weightKg ?? undefined,
      reps: reps ?? undefined,
      rpe: pendingRpe ?? undefined,
      notes: pendingNotes.trim() || undefined,
      queuedAt: Date.now(),
    };
    // On the phone first, then sent — this screen owns it while sending.
    markInFlight(clientId);
    addToOutbox(entry);
    logSetMutation.mutate(entry);
  };

  const addExerciseMutation = useMutation({
    mutationFn: (exerciseId: string) =>
      api.post<{ id?: string }>(
        `/api/workouts/sessions/${session.id}/exercises`,
        { exerciseId },
      ),
    onSuccess: (added) => {
      if (added?.id) setSelectedExerciseId(added.id);
      setAddOpen(false);
      refreshSession();
    },
    onError: (error) =>
      toast.error(
        getApiErrorMessage(
          error,
          "Could not add that exercise. Please try again.",
        ),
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
      if (editingSetId === payload.setId) setEditingSetId(null);
      refreshSession();
    },
    onError: (error) =>
      toast.error(getApiErrorMessage(error, "Could not update that set.")),
  });

  const deleteSetMutation = useMutation({
    mutationFn: (setId: string) => api.del(`/api/workouts/sets/${setId}`),
    onMutate: (setId) => setPendingDeleteSetId(setId),
    onSuccess: () => refreshSession(),
    onSettled: () => setPendingDeleteSetId(null),
    onError: (error) =>
      toast.error(getApiErrorMessage(error, "Could not delete that set.")),
  });

  const removeExerciseMutation = useMutation({
    mutationFn: (workoutExerciseId: string) =>
      api.del(`/api/workouts/exercises/${workoutExerciseId}`),
    onSuccess: (_data, workoutExerciseId) => {
      const removed = session.workoutExercises.find(
        (e) => e.id === workoutExerciseId,
      );
      if (removed) toast.success(`Removed ${removed.exercise.name}.`);
      refreshSession();
    },
    onError: (error) =>
      toast.error(getApiErrorMessage(error, "Could not remove that exercise.")),
  });

  const removeSelectedExercise = () => {
    if (!selectedExercise) return;
    if (selectedExercise.sets.length > 0) {
      setConfirmRemoveOpen(true);
    } else {
      removeExerciseMutation.mutate(selectedExercise.id);
    }
  };

  const updateStatusMutation = useMutation({
    mutationFn: (nextStatus: "PAUSED" | "IN_PROGRESS") =>
      api.patch(`/api/workouts/sessions/${session.id}`, { status: nextStatus }),
    onSuccess: (_data, nextStatus) => {
      toast.success(
        nextStatus === "PAUSED"
          ? `Paused ${session.name}.`
          : `Resumed ${session.name}.`,
      );
      refreshSession();
    },
    onError: (error) =>
      toast.error(
        getApiErrorMessage(error, "Could not update the workout status."),
      ),
  });

  const saveNotesMutation = useMutation({
    mutationFn: (notes: string) =>
      api.patch(`/api/workouts/sessions/${session.id}`, { notes }),
    onSuccess: () => {
      toast.success("Notes saved.");
      refreshSession();
    },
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
      rest.stop();
      for (const exercise of session.workoutExercises) {
        void queryClient.invalidateQueries({
          queryKey: queryKeys.previousPerformance(exercise.exercise.id),
        });
      }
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

  const startEditSet = (set: WorkoutSet) => {
    setEditingSetId(set.id);
    setEditWeight(num(set.weightKg)?.toString() ?? "");
    setEditReps(set.reps?.toString() ?? "");
    setEditNotes(set.notes ?? "");
    setEditRpe(num(set.rpe));
  };

  const saveEditedSet = () => {
    if (!editingSetId) return;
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
    updateSetMutation.mutate({ setId: editingSetId, body: payload });
  };

  const equipment = selectedExercise?.exercise.equipment ?? null;
  const upcoming = upcomingPlannedSets({
    loggedCount: selectedExercise?.sets.length ?? 0,
    targetSets: selectedExercise?.targetSets,
    current: { weightKg: parseNumber(weightText), reps: parseNumber(repsText) },
    previous: previousValues,
  });
  const nextSetNumber = (selectedExercise?.sets.length ?? 0) + 1;

  // Runs once the logged set is on screen (the optimistic row bumps the
  // count), so the scroll lands on the editor's new position.
  useEffect(() => {
    if (!centerNextSet.current) return;
    centerNextSet.current = false;
    const reduceMotion = window.matchMedia(
      "(prefers-reduced-motion: reduce)",
    ).matches;
    currentSetRef.current?.scrollIntoView({
      behavior: reduceMotion ? "auto" : "smooth",
      block: "center",
    });
  }, [nextSetNumber]);
  const plannedDone =
    selectedExercise?.targetSets != null &&
    selectedExercise.sets.length >= selectedExercise.targetSets;
  const elapsed = session.startedAt
    ? Math.round((now - new Date(session.startedAt).getTime()) / 1000)
    : null;

  const smallInput =
    "w-full rounded-xl border border-white/10 bg-[#131921]/60 px-3 py-2 text-sm text-white outline-none focus:border-[#eeff00]";

  return (
    <div className="mb-28 space-y-4">
      {/* ── Pinned bar: workout + exercise switcher (any order) ── */}
      {/* Full width, with the phone menu button inside it (this page hides
          the floating one, which used to sit on the bar's border). */}
      <div className="sticky top-2 z-30 rounded-2xl border border-white/10 bg-[#0a0c10]/95 px-4 pt-3 pb-2 shadow-2xl backdrop-blur-xl sm:top-3">
        <div className="flex items-start gap-3">
          <div className="min-w-0 flex-1">
            <h2 className="font-heading truncate text-lg font-bold tracking-tight text-white">
              {session.name}
            </h2>
            <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[#94a3b8]">
              {elapsed !== null && (
                <span className="font-semibold text-white tabular-nums">
                  {formatElapsed(elapsed)}
                </span>
              )}
              {session.status === "PAUSED" && (
                <span className="text-amber-300">Paused</span>
              )}
              {wake.supported && (
                <button
                  type="button"
                  onClick={() => wake.setEnabled(!wake.enabled)}
                  aria-pressed={wake.enabled}
                  title={wake.enabled ? "Screen stays on" : "Screen can sleep"}
                  className={cn(
                    "inline-flex cursor-pointer items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-medium transition",
                    wake.enabled
                      ? "border-[#eeff00]/30 bg-[#eeff00]/10 text-[#eeff00]"
                      : "border-white/10 bg-white/5 text-[#94a3b8]",
                  )}
                >
                  <Sun className="h-3 w-3" aria-hidden />
                  {wake.enabled ? "Screen on" : "Screen off"}
                </button>
              )}
              {syncing > 0 && (
                <span className="inline-flex items-center gap-1 text-[#eeff00]">
                  {online ? (
                    <Loader2 className="h-3 w-3 animate-spin" aria-hidden />
                  ) : (
                    <CloudOff className="h-3 w-3" aria-hidden />
                  )}
                  {online
                    ? `Saving ${syncing} set${syncing === 1 ? "" : "s"}`
                    : `${syncing} set${syncing === 1 ? "" : "s"} will sync when online`}
                </span>
              )}
            </div>
          </div>
          <button
            type="button"
            onClick={() => setMenuOpen(true)}
            aria-label="Open navigation menu"
            aria-expanded={menuOpen}
            className="-mt-0.5 -mr-1 flex size-10 shrink-0 cursor-pointer items-center justify-center rounded-full border border-white/10 bg-white/5 text-white transition hover:bg-white/10 sm:hidden"
          >
            <Menu className="h-5 w-5" />
          </button>
        </div>

        {/* Exercise switcher: swipe sideways, no visible scrollbar (it sat
            right under the pills), right edge fades to show there's more. */}
        <div
          ref={sliderRef}
          className="no-scrollbar fade-x relative mt-3 flex snap-x gap-2 overflow-x-auto pt-0.5 pb-1.5"
        >
          {sliderOrder.map((exercise) => {
            const done = exercise.sets.length;
            const target = exercise.targetSets;
            const complete = target ? done >= target : false;
            const selected = exercise.id === selectedExerciseId;
            const count = complete
              ? "✓"
              : target
                ? `${done}/${target}`
                : done || null;
            return (
              // `layout` slides a chip to its new place when it moves to the
              // end. transition-colors (not `transition`): a CSS transform
              // transition would fight the layout animation.
              <motion.button
                key={exercise.id}
                layout="position"
                transition={{ type: "spring", stiffness: 500, damping: 40 }}
                whileTap={{ scale: 0.95 }}
                data-exercise-id={exercise.id}
                type="button"
                onClick={() => setSelectedExerciseId(exercise.id)}
                aria-pressed={selected}
                className={cn(
                  "inline-flex shrink-0 cursor-pointer snap-start items-center gap-1.5 rounded-full border px-3.5 py-2 text-sm whitespace-nowrap transition-colors",
                  selected
                    ? "border-[#eeff00] bg-[#eeff00] font-semibold text-[#0a0c10]"
                    : complete
                      ? "border-[#eeff00]/25 bg-[#eeff00]/10 text-[#eeff00]"
                      : "border-white/10 bg-white/5 text-white",
                )}
              >
                {exercise.exercise.name}
                {count !== null && (
                  <span
                    className={cn(
                      "rounded-full px-1.5 text-[11px] font-semibold tabular-nums",
                      selected
                        ? "bg-[#0a0c10]/15 text-[#0a0c10]"
                        : complete
                          ? "text-[#eeff00]"
                          : "bg-white/10 text-[#94a3b8]",
                    )}
                  >
                    {count}
                  </span>
                )}
              </motion.button>
            );
          })}
          <button
            type="button"
            onClick={() => setAddOpen((open) => !open)}
            aria-expanded={addOpen}
            className="mr-6 inline-flex shrink-0 cursor-pointer snap-start items-center gap-1 rounded-full border border-dashed border-white/20 px-3.5 py-2 text-sm whitespace-nowrap text-[#94a3b8] transition hover:text-white"
          >
            {addOpen ? <X className="h-4 w-4" /> : <Plus className="h-4 w-4" />}
            Add
          </button>
        </div>
      </div>

      {addOpen && (
        <div className="grid gap-3 rounded-2xl border border-white/10 bg-[#131921]/60 p-4 sm:grid-cols-[1fr_auto]">
          {availableExercises.length > 0 ? (
            <>
              <GlassSelectSearchable
                value={selectedExerciseToAddId}
                onChange={setSelectedExerciseToAddId}
                placeholder="Search exercises"
                options={availableExercises.map((e) => ({
                  value: e.id,
                  label: e.name,
                }))}
                className="w-full rounded-xl border border-white/10 bg-[#131921]/60 px-4 py-3 text-sm text-white"
              />
              <button
                type="button"
                onClick={() =>
                  selectedExerciseToAddId &&
                  addExerciseMutation.mutate(selectedExerciseToAddId)
                }
                disabled={
                  addExerciseMutation.isPending || !selectedExerciseToAddId
                }
                aria-busy={addExerciseMutation.isPending}
                className="glass-button-lime inline-flex cursor-pointer items-center justify-center gap-1.5 px-5 py-3 text-sm disabled:cursor-not-allowed disabled:opacity-50"
              >
                {addExerciseMutation.isPending ? (
                  <LoadingDots />
                ) : (
                  "Add exercise"
                )}
              </button>
            </>
          ) : (
            <p className="text-sm text-[#94a3b8] sm:col-span-2">
              Create an exercise in the library before adding it here.
            </p>
          )}
        </div>
      )}

      {session.deload && (
        <div className="rounded-xl border border-sky-400/25 bg-sky-400/5 px-4 py-3 text-sm text-sky-200">
          <span className="font-semibold text-sky-300">Deload week.</span>{" "}
          {session.deload.volumeCut}% fewer sets
          {session.deload.intensityCut > 0
            ? `, ${session.deload.intensityCut}% lighter`
            : ""}
          , effort capped at RPE 7.
        </div>
      )}

      {/* ── Current exercise ── */}
      {selectedExercise ? (
        <section
          aria-labelledby="current-exercise"
          className="space-y-4 rounded-2xl border border-white/10 bg-[#131921]/60 p-3 sm:p-4"
        >
          <div className="flex items-start gap-2">
            <h3
              id="current-exercise"
              className="font-heading min-w-0 flex-1 pt-0.5 text-xl leading-tight font-bold tracking-tight text-white"
            >
              {selectedExercise.exercise.name}
            </h3>
            <button
              type="button"
              onClick={() =>
                showExerciseInfo(selectedExercise.exercise, {
                  restEndsAt: rest.timer?.endsAt ?? null,
                })
              }
              className="inline-flex shrink-0 cursor-pointer items-center gap-1 rounded-full border border-white/10 bg-white/5 px-2.5 py-1 text-xs font-semibold text-white transition hover:border-[#eeff00]/40 hover:text-[#eeff00]"
            >
              <CircleHelp className="h-3.5 w-3.5" aria-hidden />
              How to
            </button>
            <span className="shrink-0 rounded-full bg-white/5 px-2.5 py-1 text-xs font-semibold text-[#94a3b8] tabular-nums">
              {selectedExercise.sets.length}
              {selectedExercise.targetSets
                ? ` / ${selectedExercise.targetSets}`
                : ""}{" "}
              sets
            </span>
            <button
              type="button"
              onClick={removeSelectedExercise}
              // Not while a set for it is still syncing: the set would be
              // posted to an entry that no longer exists.
              disabled={
                removeExerciseMutation.isPending ||
                selectedExercise.sets.some((set) => set.pending)
              }
              aria-label={`Remove ${selectedExercise.exercise.name} from this workout`}
              title="Remove from workout"
              className="shrink-0 cursor-pointer rounded-full p-1.5 text-[#94a3b8] transition hover:text-red-400 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {removeExerciseMutation.isPending ? (
                <LoadingDots />
              ) : (
                <Trash2 className="h-4 w-4" />
              )}
            </button>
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
            onUse={(weightKg, reps) =>
              setDraft({
                weight: formatKg(weightKg),
                ...(reps ? { reps: String(reps) } : {}),
              })
            }
          />

          {previousPerformance && previousPerformance.sets.length > 0 && (
            <p className="text-sm text-[#94a3b8]">
              Last time:{" "}
              <span className="text-white">
                {previousPerformance.sets
                  .map((s) => `${formatKg(num(s.weightKg))} × ${s.reps ?? "—"}`)
                  .join(" · ")}
              </span>
            </p>
          )}

          {/* ── Set checklist: done → current → planned ── */}
          <ol className="space-y-2.5">
            {selectedExercise.sets.map((set, index) => (
              <li
                key={set.id}
                className="rounded-xl border border-white/10 bg-white/5 px-3 py-2.5 text-sm"
              >
                {editingSetId === set.id ? (
                  <div className="space-y-2">
                    <div className="grid grid-cols-3 gap-2">
                      <input
                        inputMode="decimal"
                        value={editWeight}
                        onChange={(e) => setEditWeight(e.target.value)}
                        className={smallInput}
                        placeholder="kg"
                        aria-label="Weight"
                      />
                      <input
                        inputMode="numeric"
                        value={editReps}
                        onChange={(e) => setEditReps(e.target.value)}
                        className={smallInput}
                        placeholder="Reps"
                        aria-label="Reps"
                      />
                      <input
                        value={editNotes}
                        onChange={(e) => setEditNotes(e.target.value)}
                        className={smallInput}
                        placeholder="Note"
                        aria-label="Note"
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
                        onClick={saveEditedSet}
                        disabled={updateSetMutation.isPending}
                        className="cursor-pointer rounded-lg border border-[#eeff00]/20 bg-[#eeff00]/10 px-3 py-1.5 text-xs font-medium text-[#eeff00] disabled:opacity-50"
                      >
                        {updateSetMutation.isPending ? <LoadingDots /> : "Save"}
                      </button>
                      <button
                        type="button"
                        onClick={() => setEditingSetId(null)}
                        className="cursor-pointer rounded-lg border border-white/10 bg-white/5 px-3 py-1.5 text-xs font-medium text-white"
                      >
                        Cancel
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="flex items-center gap-3">
                    <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#eeff00]/15 text-xs font-bold text-[#eeff00]">
                      {set.pending ? (
                        <Loader2
                          className="h-3.5 w-3.5 animate-spin"
                          aria-label="Saving"
                        />
                      ) : (
                        <Check className="h-3.5 w-3.5" aria-label="Saved" />
                      )}
                    </span>
                    <span className="min-w-0 flex-1 text-white tabular-nums">
                      <span className="text-[#94a3b8]">Set {index + 1} · </span>
                      <span className="font-semibold">
                        {formatKg(num(set.weightKg))} kg
                      </span>{" "}
                      × {set.reps ?? "—"}
                      {num(set.rpe) !== null && (
                        <span className="ml-2 text-xs text-[#94a3b8]">
                          RPE {num(set.rpe)}
                        </span>
                      )}
                      {set.notes && (
                        <span className="ml-2 text-xs text-[#94a3b8]">
                          · {set.notes}
                        </span>
                      )}
                    </span>
                    {!set.pending && (
                      <span className="flex shrink-0 gap-0.5">
                        <button
                          type="button"
                          onClick={() => startEditSet(set)}
                          aria-label={`Edit set ${index + 1}`}
                          className="cursor-pointer rounded-lg p-2 text-[#94a3b8] transition hover:text-[#eeff00]"
                        >
                          <Pencil className="h-4 w-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => deleteSetMutation.mutate(set.id)}
                          disabled={deleteSetMutation.isPending}
                          aria-label={`Delete set ${index + 1}`}
                          className="cursor-pointer rounded-lg p-2 text-[#94a3b8] transition hover:text-red-400 disabled:opacity-50"
                        >
                          {pendingDeleteSetId === set.id ? (
                            <LoadingDots />
                          ) : (
                            <Trash2 className="h-4 w-4" />
                          )}
                        </button>
                      </span>
                    )}
                  </div>
                )}
              </li>
            ))}

            {/* Current set — pre-filled, one tap to log */}
            <li
              ref={currentSetRef}
              className="space-y-4 rounded-2xl border border-[#eeff00]/40 bg-[#eeff00]/[0.04] p-3.5 sm:p-4"
            >
              <p className="text-xs font-semibold tracking-wider text-[#eeff00] uppercase">
                {plannedDone
                  ? `Extra set ${nextSetNumber}`
                  : `Set ${nextSetNumber}`}
              </p>
              <div className="grid gap-3 sm:grid-cols-2">
                <NumberStepper
                  id="set-weight"
                  label="Weight"
                  unit="kg"
                  decimal
                  value={weightText}
                  onChange={(weight) => setDraft({ weight })}
                  onStep={(direction) =>
                    setDraft({
                      weight: formatKg(
                        stepWeight(
                          parseNumber(weightText),
                          direction,
                          equipment,
                        ),
                      ),
                    })
                  }
                />
                <NumberStepper
                  id="set-reps"
                  label="Reps"
                  value={repsText}
                  onChange={(reps) => setDraft({ reps })}
                  onStep={(direction) =>
                    setDraft({
                      reps: String(stepReps(parseNumber(repsText), direction)),
                    })
                  }
                />
              </div>

              <RpePicker
                id="rpe-new"
                value={pendingRpe}
                onChange={setPendingRpe}
              />

              {showNote ? (
                <input
                  value={pendingNotes}
                  onChange={(e) => setPendingNotes(e.target.value)}
                  placeholder="Note for this set (optional)"
                  maxLength={500}
                  autoFocus
                  className={smallInput}
                />
              ) : (
                <button
                  type="button"
                  onClick={() => setShowNote(true)}
                  className="cursor-pointer text-xs text-[#94a3b8] transition hover:text-white"
                >
                  + Add a note
                </button>
              )}

              <button
                type="button"
                onClick={logSet}
                className="glass-button-lime flex w-full cursor-pointer items-center justify-center gap-2 rounded-2xl py-4 text-base active:scale-[0.99]"
              >
                <Check className="h-5 w-5" />
                Log set {nextSetNumber}
                {weightText || repsText
                  ? ` · ${weightText || "—"} kg × ${repsText || "—"}`
                  : ""}
              </button>
            </li>

            {/* Planned sets still to do */}
            {upcoming.map((row) => (
              <li
                key={row.setNumber}
                className="flex items-center gap-3 rounded-xl border border-dashed border-white/10 px-3 py-2.5 text-sm text-[#94a3b8] tabular-nums"
              >
                <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-white/15 text-xs">
                  {row.setNumber}
                </span>
                Set {row.setNumber} · {formatKg(row.weightKg)} kg ×{" "}
                {row.reps ?? "—"}
              </li>
            ))}
          </ol>
        </section>
      ) : (
        <p className="rounded-2xl border border-dashed border-white/10 p-6 text-center text-sm text-[#94a3b8]">
          Add an exercise to start logging.
        </p>
      )}

      {/* ── Everything not needed mid-set ── */}
      <details className="group rounded-2xl border border-white/10 bg-[#131921]/60">
        <summary className="flex cursor-pointer list-none items-center justify-between px-4 py-3.5 text-sm font-semibold text-white [&::-webkit-details-marker]:hidden">
          Workout details
          <ChevronDown
            className="h-4 w-4 text-[#94a3b8] transition group-open:rotate-180"
            aria-hidden
          />
        </summary>
        <div className="space-y-4 border-t border-white/10 p-4">
          <div className="grid grid-cols-3 gap-3 text-center">
            {[
              ["Exercises", summary.exerciseCount],
              ["Sets", summary.totalSets],
              [
                "Volume",
                `${Math.round(summary.totalVolume).toLocaleString()} kg`,
              ],
            ].map(([label, value]) => (
              <div
                key={String(label)}
                className="rounded-xl border border-white/10 bg-white/5 p-3"
              >
                <p className="text-[10px] font-semibold tracking-wider text-[#94a3b8] uppercase">
                  {label}
                </p>
                <p className="font-heading mt-1 text-lg font-bold text-white">
                  {value}
                </p>
              </div>
            ))}
          </div>
          <label className="block text-sm font-medium text-white">
            Workout notes
            <textarea
              value={sessionNotes}
              onChange={(e) => setSessionNotes(e.target.value)}
              maxLength={2000}
              placeholder="How did it feel?"
              className="mt-1 min-h-20 w-full rounded-xl border border-white/10 bg-[#131921]/60 px-4 py-3 text-sm text-white outline-none focus:border-[#eeff00]"
            />
          </label>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => saveNotesMutation.mutate(sessionNotes)}
              disabled={saveNotesMutation.isPending}
              className="inline-flex cursor-pointer items-center rounded-xl border border-white/10 bg-white/5 px-4 py-2 text-sm font-medium text-white transition hover:bg-white/10 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {saveNotesMutation.isPending ? <LoadingDots /> : "Save notes"}
            </button>
            <button
              type="button"
              onClick={() =>
                updateStatusMutation.mutate(
                  session.status === "PAUSED" ? "IN_PROGRESS" : "PAUSED",
                )
              }
              disabled={updateStatusMutation.isPending}
              className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-white/10 bg-white/5 px-4 py-2 text-sm font-medium text-white transition hover:bg-white/10 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {session.status === "PAUSED" ? (
                <Play className="h-4 w-4" />
              ) : (
                <Pause className="h-4 w-4" />
              )}
              {session.status === "PAUSED" ? "Resume" : "Pause"}
            </button>
            <button
              type="button"
              onClick={() => void onDiscard()}
              disabled={discardPending}
              className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-2 text-sm font-medium text-red-400 transition hover:bg-red-500/20 disabled:cursor-not-allowed disabled:opacity-50"
            >
              <Trash2 className="h-4 w-4" />
              Discard workout
            </button>
          </div>
        </div>
      </details>

      <button
        type="button"
        onClick={() => finishMutation.mutate()}
        disabled={finishMutation.isPending || syncing > 0}
        aria-busy={finishMutation.isPending}
        className="flex w-full cursor-pointer items-center justify-center gap-2 rounded-2xl border border-white/15 bg-white/5 py-4 text-base font-semibold text-white transition hover:border-[#eeff00]/40 disabled:cursor-not-allowed disabled:opacity-50"
      >
        {finishMutation.isPending ? (
          <LoadingDots />
        ) : syncing > 0 ? (
          "Saving sets…"
        ) : (
          <>
            <Flag className="h-5 w-5" />
            Finish workout
          </>
        )}
      </button>

      <ConfirmDialog
        open={confirmRemoveOpen}
        onOpenChange={setConfirmRemoveOpen}
        title={`Remove ${selectedExercise?.exercise.name ?? "this exercise"}?`}
        description={`This deletes the ${selectedExercise?.sets.length ?? 0} set${selectedExercise?.sets.length === 1 ? "" : "s"} you logged for it in this workout.`}
        confirmLabel="Remove"
        destructive
        onConfirm={() => {
          if (selectedExercise)
            removeExerciseMutation.mutate(selectedExercise.id);
          setConfirmRemoveOpen(false);
        }}
      />

      <RestTimerBar
        timer={rest.timer}
        onAdjust={rest.adjust}
        onStop={rest.stop}
        audio={rest.audioRef.current}
      />
    </div>
  );
}
