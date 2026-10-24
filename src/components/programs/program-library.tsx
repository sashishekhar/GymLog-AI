"use client";

import { useState } from "react";
import {
  Ban,
  Clock,
  ListChecks,
  Plus,
  SlidersHorizontal,
  X,
} from "lucide-react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Dialog } from "radix-ui";

import {
  DemoThumb,
  useExerciseInfo,
} from "@/components/exercises/exercise-info";
import { ExcludeDialog } from "@/components/programs/exclude-dialog";
import { EmptyState } from "@/components/ui/empty-state";
import { LoadingDots } from "@/components/ui/loading-dots";
import { PillBadge } from "@/components/ui/pill-badge";
import { useToast } from "@/components/ui/toast";
import { api, getApiErrorMessage } from "@/lib/api";
import { queryKeys } from "@/lib/query-keys";
import { cn } from "@/lib/utils";
import {
  daysPerWeek,
  EQUIPMENT_LABELS,
  excludedIn,
  exercisesPerWorkout,
  findProgram,
  formatExerciseRange,
  formatPrescription,
  GOAL_LABELS,
  LEVEL_LABELS,
  programMinutes,
  PROGRAMS,
  SIZE_BUCKETS,
  sizeBucket,
  TIME_BUCKETS,
  timeBucket,
  WEEK,
  type Program,
  type ProgramEquipment,
  type ProgramGoal,
  type ProgramLevel,
} from "@/lib/programs";

// Stable empty list: the exclude dialog re-seeds its draft when `selected`
// changes, so a fresh [] each render would loop while it's open.
const NO_NAMES: string[] = [];

const DAY_OPTIONS = [...new Set(PROGRAMS.map(daysPerWeek))].sort(
  (a, b) => a - b,
);

function Chip({
  active,
  onClick,
  children,
}: {
  active: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      aria-pressed={active}
      onClick={onClick}
      className={cn(
        "shrink-0 cursor-pointer rounded-full border px-3.5 py-1.5 text-sm font-medium whitespace-nowrap transition",
        active
          ? "border-[#eeff00] bg-[#eeff00] text-[#0a0c10]"
          : "border-white/10 bg-white/5 text-white hover:border-white/20",
      )}
    >
      {children}
    </button>
  );
}

function FilterRow<T>({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: T | null;
  options: Array<{ value: T; label: string }>;
  onChange: (value: T | null) => void;
}) {
  return (
    <div role="group" aria-label={label} className="flex items-center gap-3">
      <span className="w-20 shrink-0 text-xs font-semibold tracking-wider text-[#94a3b8] uppercase">
        {label}
      </span>
      <div className="no-scrollbar fade-x flex gap-2 overflow-x-auto py-0.5 pr-6">
        <Chip active={value === null} onClick={() => onChange(null)}>
          Any
        </Chip>
        {options.map((option) => (
          <Chip
            key={String(option.value)}
            active={value === option.value}
            onClick={() =>
              onChange(value === option.value ? null : option.value)
            }
          >
            {option.label}
          </Chip>
        ))}
      </div>
    </div>
  );
}

/** Mon–Sun at a glance: which workout lands on which day. */
function WeekStrip({ program }: { program: Program }) {
  return (
    <ol
      className="mt-4 grid grid-cols-7 gap-1 sm:gap-1.5"
      aria-label="Weekly schedule"
    >
      {WEEK.map((day) => {
        const index = program.schedule[day];
        const workout = index === undefined ? null : program.workouts[index];
        return (
          <li
            key={day}
            aria-label={`${day.toLowerCase()}: ${workout?.name ?? "rest"}`}
            className={cn(
              "flex flex-col items-center rounded-lg border px-0.5 py-1.5",
              workout
                ? "border-[#eeff00]/30 bg-[#eeff00]/10 text-[#eeff00]"
                : "border-white/5 bg-white/[0.03] text-[#475569]",
            )}
          >
            <span className="text-[10px] font-semibold">{day.slice(0, 1)}</span>
            <span className="w-full truncate text-center text-[10px] font-bold tracking-tight">
              {workout?.short ?? "Rest"}
            </span>
          </li>
        );
      })}
    </ol>
  );
}

function ProgramCard({
  program,
  onUse,
  focused = false,
  excluded = [],
}: {
  program: Program;
  onUse: () => void;
  /** Opened from a shared link: highlighted, workouts expanded. */
  focused?: boolean;
  /** Its exercises that are on the user's never-include list. */
  excluded?: string[];
}) {
  const showExerciseInfo = useExerciseInfo();
  return (
    <article
      className={cn(
        // p-5 on phones: the 7-day strip needs the width ("Ch+Tr" fits).
        "glass-card flex flex-col p-5 sm:p-6",
        focused && "ring-2 ring-[#eeff00]/50",
      )}
    >
      {excluded.length > 0 ? (
        <p className="mb-4 flex items-start gap-2 rounded-xl border border-red-500/25 bg-red-500/10 px-3 py-2 text-xs text-red-300">
          <Ban className="mt-px h-3.5 w-3.5 shrink-0" aria-hidden />
          <span>Includes {excluded.join(", ")}, which you never want.</span>
        </p>
      ) : null}
      <div className="flex flex-wrap gap-2">
        <PillBadge variant="lime">{daysPerWeek(program)} days / week</PillBadge>
        <PillBadge>{LEVEL_LABELS[program.level]}</PillBadge>
        <PillBadge>{GOAL_LABELS[program.goal]}</PillBadge>
        <PillBadge>{EQUIPMENT_LABELS[program.equipment]}</PillBadge>
      </div>
      <h2 className="font-heading mt-4 text-xl font-bold tracking-tight text-white">
        {program.name}
      </h2>
      <p className="mt-1 text-sm text-[#94a3b8]">{program.summary}</p>
      <p className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-[#cbd5e1]">
        <span className="inline-flex items-center gap-1.5">
          <Clock className="h-3.5 w-3.5 text-[#94a3b8]" aria-hidden />≈{" "}
          {programMinutes(program)} min a workout
        </span>
        <span className="inline-flex items-center gap-1.5">
          <ListChecks className="h-3.5 w-3.5 text-[#94a3b8]" aria-hidden />
          {formatExerciseRange(exercisesPerWorkout(program))}
        </span>
      </p>

      <WeekStrip program={program} />

      <details
        open={focused || undefined}
        className="group mt-4 rounded-xl border border-white/10 bg-white/[0.03]"
      >
        <summary className="flex cursor-pointer list-none items-center justify-between px-4 py-3 text-sm font-semibold text-white [&::-webkit-details-marker]:hidden">
          See the workouts
          <span className="text-[#94a3b8] transition group-open:rotate-180">
            ▾
          </span>
        </summary>
        <div className="space-y-4 border-t border-white/10 px-4 py-4">
          <p className="text-sm leading-6 text-[#94a3b8]">{program.about}</p>
          {program.workouts.map((workout) => (
            <div key={workout.name}>
              <h3 className="text-xs font-semibold tracking-wider text-[#eeff00] uppercase">
                {workout.name}
              </h3>
              <ul className="mt-2 space-y-1.5">
                {workout.exercises.map((exercise) => (
                  <li
                    key={exercise.name}
                    className="rounded-lg bg-white/5 px-3 py-2 text-sm"
                  >
                    <div className="flex items-center justify-between gap-3">
                      <button
                        type="button"
                        onClick={() =>
                          showExerciseInfo({ name: exercise.name })
                        }
                        className="flex min-w-0 cursor-pointer items-center gap-2.5 text-left text-white transition hover:text-[#eeff00]"
                      >
                        <DemoThumb exercise={exercise} className="size-8" />
                        <span className="min-w-0">{exercise.name}</span>
                      </button>
                      <span className="shrink-0 text-xs text-[#94a3b8] tabular-nums">
                        {formatPrescription({
                          sets: exercise.sets,
                          reps: exercise.reps,
                          rpe: exercise.rpe,
                        })}
                      </span>
                    </div>
                    {exercise.notes ? (
                      <p className="mt-0.5 text-xs text-[#94a3b8]">
                        {exercise.notes}
                      </p>
                    ) : null}
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      </details>

      {/* Pinned to the bottom so buttons line up across a row of cards. */}
      <div className="mt-auto pt-5">
        <button
          type="button"
          onClick={onUse}
          className="glass-button-lime inline-flex w-full cursor-pointer items-center justify-center px-5 py-2.5 text-sm sm:w-auto"
        >
          Use this program
        </button>
      </div>
    </article>
  );
}

export function ProgramLibrary() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const toast = useToast();
  const [days, setDays] = useState<number | null>(null);
  const [goal, setGoal] = useState<ProgramGoal | null>(null);
  const [level, setLevel] = useState<ProgramLevel | null>(null);
  const [equipment, setEquipment] = useState<ProgramEquipment | null>(null);
  const [size, setSize] = useState<string | null>(null);
  const [time, setTime] = useState<string | null>(null);
  const [moreOpen, setMoreOpen] = useState(false);
  const [excludeOpen, setExcludeOpen] = useState(false);
  const [showBlocked, setShowBlocked] = useState(false);
  const [chosen, setChosen] = useState<Program | null>(null);
  // /workouts/programs?program=<slug>: a shared routine that is an unchanged
  // built-in program lands here, with that program open at the top.
  const focused = findProgram(useSearchParams().get("program") ?? "") ?? null;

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

  // "Never include" list, saved on the account.
  const { data: excluded = NO_NAMES } = useQuery<string[]>({
    queryKey: queryKeys.excludedExercises,
    queryFn: async () =>
      (
        await api.get<{ names: string[] }>(
          "/api/preferences/excluded-exercises",
        )
      ).names,
  });
  const saveExcluded = useMutation({
    mutationFn: async (names: string[]) =>
      (
        await api.put<{ names: string[] }>(
          "/api/preferences/excluded-exercises",
          { names },
        )
      ).names,
    // Optimistic: chips and the list update on tap.
    onMutate: async (names) => {
      await queryClient.cancelQueries({
        queryKey: queryKeys.excludedExercises,
      });
      const previous = queryClient.getQueryData<string[]>(
        queryKeys.excludedExercises,
      );
      queryClient.setQueryData(queryKeys.excludedExercises, names);
      return { previous };
    },
    onSuccess: (names) => {
      queryClient.setQueryData(queryKeys.excludedExercises, names);
      setExcludeOpen(false);
    },
    onError: (error, _names, context) => {
      queryClient.setQueryData(
        queryKeys.excludedExercises,
        context?.previous ?? [],
      );
      toast.error(getApiErrorMessage(error, "Could not save your list."));
    },
  });

  const importProgram = useMutation({
    mutationFn: (input: { program: Program; setAsRoutine: boolean }) =>
      api.post<{
        templates: Array<{ id: string; name: string }>;
        routine: { id: string; name: string } | null;
      }>(`/api/programs/${input.program.slug}/import`, {
        setAsRoutine: input.setAsRoutine,
      }),
    onSuccess: (result, { program, setAsRoutine }) => {
      queryClient.invalidateQueries({ queryKey: queryKeys.templates });
      queryClient.invalidateQueries({ queryKey: queryKeys.routines });
      queryClient.invalidateQueries({ queryKey: queryKeys.routineToday });
      setChosen(null);
      toast.success(
        setAsRoutine
          ? `${program.name} is now your weekly routine.`
          : `Added ${result.templates.length} workouts to your templates.`,
      );
      router.push(setAsRoutine ? "/routines" : "/workouts");
    },
    onError: (error) =>
      toast.error(getApiErrorMessage(error, "Could not add the program.")),
  });

  const excludedSet = new Set(excluded);
  const matches = PROGRAMS.filter(
    (program) =>
      program !== focused &&
      (days === null || daysPerWeek(program) === days) &&
      (goal === null || program.goal === goal) &&
      (level === null || program.level === level) &&
      (equipment === null || program.equipment === equipment) &&
      (size === null || sizeBucket(program) === size) &&
      (time === null || timeBucket(program) === time),
  );
  // Struck off by the never-include list (shown only on request).
  const blocked = matches.filter(
    (program) => excludedIn(program, excludedSet).length > 0,
  );
  const visible = showBlocked
    ? matches
    : matches.filter((program) => !blocked.includes(program));
  const blockedBy = [
    ...new Set(blocked.flatMap((program) => excludedIn(program, excludedSet))),
  ];
  const moreCount = [goal, level, equipment, size, time].filter(
    (value) => value !== null,
  ).length;
  const clearFilters = () => {
    setDays(null);
    setGoal(null);
    setLevel(null);
    setEquipment(null);
    setSize(null);
    setTime(null);
  };
  const pending = importProgram.isPending;

  return (
    <main className="min-h-dvh bg-[#0a0c10] pb-28">
      <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6 lg:px-8">
        <div className="mb-8 flex flex-col gap-3">
          <Link
            href="/workouts"
            className="text-sm font-semibold text-[#EEFF00] hover:opacity-80"
          >
            ← Back to workouts
          </Link>
          <h1 className="font-heading text-3xl font-bold tracking-tight text-white sm:text-4xl">
            Programs
          </h1>
          <p className="max-w-2xl text-sm leading-7 text-[#94a3b8]">
            Ready-made weekly plans. Adding one gives you ordinary templates you
            own, so you can swap exercises, sets or days whenever you like.
          </p>
        </div>

        {focused ? (
          <section aria-labelledby="shared-program" className="mb-10">
            <p
              id="shared-program"
              className="mb-3 text-xs font-semibold tracking-widest text-[#EEFF00] uppercase"
            >
              Shared program
            </p>
            <div className="lg:max-w-3xl">
              <ProgramCard
                program={focused}
                focused
                excluded={excludedIn(focused, excludedSet)}
                onUse={() => setChosen(focused)}
              />
            </div>
            <h2 className="font-heading mt-10 text-xl font-bold tracking-tight text-white">
              All programs
            </h2>
          </section>
        ) : null}

        <section
          aria-label="Filters"
          className="glass-card mb-4 space-y-3 p-4 sm:p-5"
        >
          <FilterRow
            label="Days"
            value={days}
            onChange={setDays}
            options={DAY_OPTIONS.map((n) => ({ value: n, label: `${n} days` }))}
          />

          {/* Never include: always visible, it changes the whole list. */}
          <div
            role="group"
            aria-label="Never include"
            className="flex items-start gap-3"
          >
            <span className="w-20 shrink-0 pt-2 text-xs font-semibold tracking-wider text-[#94a3b8] uppercase">
              Exclude
            </span>
            <div className="flex min-w-0 flex-wrap gap-2 py-0.5">
              {excluded.map((name) => (
                <span
                  key={name}
                  className="inline-flex max-w-full items-center gap-1 rounded-full border border-red-500/30 bg-red-500/10 py-1.5 pr-1.5 pl-3 text-sm text-red-300"
                >
                  <span className="truncate">{name}</span>
                  <button
                    type="button"
                    onClick={() =>
                      saveExcluded.mutate(excluded.filter((n) => n !== name))
                    }
                    aria-label={`Allow ${name} again`}
                    className="shrink-0 cursor-pointer rounded-full p-0.5 transition hover:bg-red-500/20"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </span>
              ))}
              <button
                type="button"
                onClick={() => setExcludeOpen(true)}
                className="inline-flex shrink-0 cursor-pointer items-center gap-1 rounded-full border border-dashed border-white/20 px-3.5 py-1.5 text-sm text-[#94a3b8] transition hover:border-white/40 hover:text-white"
              >
                <Plus className="h-3.5 w-3.5" aria-hidden />
                {excluded.length > 0 ? "Edit" : "Exercises you never want"}
              </button>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-white/5 pt-3">
            <button
              type="button"
              onClick={() => setMoreOpen((open) => !open)}
              aria-expanded={moreOpen}
              aria-controls="more-filters"
              className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-white/10 bg-white/5 px-3.5 py-2 text-sm font-medium text-white transition hover:bg-white/10"
            >
              <SlidersHorizontal className="h-4 w-4" aria-hidden />
              More filters
              {moreCount > 0 ? (
                <span className="rounded-full bg-[#eeff00] px-1.5 text-xs font-bold text-[#0a0c10] tabular-nums">
                  {moreCount}
                </span>
              ) : null}
            </button>
            {days !== null || moreCount > 0 ? (
              <button
                type="button"
                onClick={clearFilters}
                className="cursor-pointer rounded-lg px-2 py-1 text-sm text-[#94a3b8] transition hover:text-white"
              >
                Clear filters
              </button>
            ) : null}
          </div>

          {moreOpen ? (
            <div id="more-filters" className="space-y-3">
              <FilterRow
                label="Time"
                value={time}
                onChange={setTime}
                options={TIME_BUCKETS}
              />
              <FilterRow
                label="Exercises"
                value={size}
                onChange={setSize}
                options={SIZE_BUCKETS}
              />
              <FilterRow
                label="Goal"
                value={goal}
                onChange={setGoal}
                options={(Object.keys(GOAL_LABELS) as ProgramGoal[]).map(
                  (g) => ({ value: g, label: GOAL_LABELS[g] }),
                )}
              />
              <FilterRow
                label="Level"
                value={level}
                onChange={setLevel}
                options={(Object.keys(LEVEL_LABELS) as ProgramLevel[]).map(
                  (l) => ({ value: l, label: LEVEL_LABELS[l] }),
                )}
              />
              <FilterRow
                label="Kit"
                value={equipment}
                onChange={setEquipment}
                options={(
                  Object.keys(EQUIPMENT_LABELS) as ProgramEquipment[]
                ).map((e) => ({ value: e, label: EQUIPMENT_LABELS[e] }))}
              />
            </div>
          ) : null}
        </section>

        {blocked.length > 0 ? (
          <p className="mb-4 flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-[#94a3b8]">
            <Ban className="h-4 w-4 shrink-0 text-red-400" aria-hidden />
            <span>
              {blocked.length} {blocked.length === 1 ? "program" : "programs"}{" "}
              {showBlocked ? "include" : "hidden: they include"}{" "}
              {blockedBy.slice(0, 3).join(", ")}
              {blockedBy.length > 3 ? ` and ${blockedBy.length - 3} more` : ""}.
            </span>
            <button
              type="button"
              onClick={() => setShowBlocked((show) => !show)}
              className="cursor-pointer font-semibold text-[#eeff00] hover:underline"
            >
              {showBlocked ? "Hide them" : "Show anyway"}
            </button>
          </p>
        ) : null}

        {visible.length === 0 ? (
          blocked.length > 0 && !showBlocked ? (
            <EmptyState
              title="Every match has an excluded exercise"
              message="Loosen the filters, or look at the hidden programs anyway."
              action={{
                label: "Show anyway",
                onClick: () => setShowBlocked(true),
              }}
            />
          ) : (
            <EmptyState
              title="No program matches"
              message="Try fewer filters. Any program can be edited after you add it."
              action={{ label: "Clear filters", onClick: clearFilters }}
            />
          )
        ) : (
          <div className="grid gap-6 md:grid-cols-2">
            {visible.map((program) => (
              <ProgramCard
                key={program.slug}
                program={program}
                excluded={excludedIn(program, excludedSet)}
                onUse={() => setChosen(program)}
              />
            ))}
          </div>
        )}
      </div>

      <ExcludeDialog
        open={excludeOpen}
        onOpenChange={setExcludeOpen}
        selected={excluded}
        saving={saveExcluded.isPending}
        onSave={(names) => saveExcluded.mutate(names)}
      />

      <Dialog.Root
        open={chosen !== null}
        onOpenChange={(open) => {
          if (!open && !pending) setChosen(null);
        }}
      >
        <Dialog.Portal>
          <Dialog.Overlay className="fixed inset-0 z-[90] bg-black/60 backdrop-blur-sm" />
          <Dialog.Content className="fixed top-1/2 left-1/2 z-[95] w-[calc(100vw-2rem)] max-w-sm -translate-x-1/2 -translate-y-1/2 rounded-2xl border border-white/10 bg-[#131921]/95 p-6 shadow-2xl backdrop-blur-xl">
            {chosen ? (
              <>
                <Dialog.Title className="font-heading text-lg font-bold text-white">
                  Add {chosen.name}?
                </Dialog.Title>
                <Dialog.Description className="mt-2 text-sm leading-6 text-[#94a3b8]">
                  You&apos;ll get {chosen.workouts.length} workouts as your own
                  templates. Edit or delete them any time.
                </Dialog.Description>
                <div className="mt-6 space-y-3">
                  <button
                    type="button"
                    disabled={pending}
                    aria-busy={
                      pending && importProgram.variables?.setAsRoutine === true
                    }
                    onClick={() =>
                      importProgram.mutate({
                        program: chosen,
                        setAsRoutine: true,
                      })
                    }
                    className="glass-button-lime flex w-full cursor-pointer flex-col items-center px-4 py-3 text-sm disabled:cursor-not-allowed disabled:opacity-60"
                  >
                    {pending && importProgram.variables?.setAsRoutine ? (
                      <LoadingDots />
                    ) : (
                      <>
                        <span className="font-semibold">
                          Add and make it my week
                        </span>
                        <span className="mt-0.5 text-xs font-normal opacity-70">
                          {activeRoutine
                            ? `Replaces “${activeRoutine.name}” as your active routine`
                            : "Sets up your weekly routine, starting Monday"}
                        </span>
                      </>
                    )}
                  </button>
                  <button
                    type="button"
                    disabled={pending}
                    aria-busy={
                      pending && importProgram.variables?.setAsRoutine === false
                    }
                    onClick={() =>
                      importProgram.mutate({
                        program: chosen,
                        setAsRoutine: false,
                      })
                    }
                    className="flex w-full cursor-pointer items-center justify-center rounded-xl border border-white/10 bg-white/5 px-4 py-3 text-sm font-medium text-white transition hover:bg-white/10 disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    {pending && !importProgram.variables?.setAsRoutine ? (
                      <LoadingDots />
                    ) : (
                      "Just add the workouts"
                    )}
                  </button>
                  <Dialog.Close asChild>
                    <button
                      type="button"
                      disabled={pending}
                      className="w-full cursor-pointer py-2 text-sm text-[#94a3b8] transition hover:text-white disabled:cursor-not-allowed"
                    >
                      Cancel
                    </button>
                  </Dialog.Close>
                </div>
              </>
            ) : null}
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>
    </main>
  );
}
