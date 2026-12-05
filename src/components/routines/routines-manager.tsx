"use client";

import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Play, Pencil, Share2, Trash2 } from "lucide-react";
import { GlassSelect } from "@/components/ui/glass-select";
import { SkeletonCard } from "@/components/ui/skeleton";
import { EmptyState } from "@/components/ui/empty-state";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { LoadingDots } from "@/components/ui/loading-dots";
import { api, getApiErrorMessage } from "@/lib/api";
import { queryKeys } from "@/lib/query-keys";
import { useToast } from "@/components/ui/toast";
import { ShareLinkDialog } from "@/components/workouts/share-link-dialog";
import { useIsDemo } from "@/components/demo/use-demo-status";

/* -------------------------------------------------------------------------- */
/*  Types                                                                     */
/* -------------------------------------------------------------------------- */

interface Template {
  id: string;
  name: string;
}

interface RoutineDay {
  dayOfWeek: string;
  templateId: string | null;
  isRestDay: boolean;
  workoutTemplate?: { id: string; name: string } | null;
}

interface Routine {
  id: string;
  name: string;
  startDay: string;
  summaryDay: string;
  isActive: boolean;
  /** Set while the routine's share link is on. */
  shareCode?: string | null;
  days: RoutineDay[];
  createdAt: string;
}

/* -------------------------------------------------------------------------- */
/*  Helpers                                                                   */
/* -------------------------------------------------------------------------- */

const DAYS_OF_WEEK = [
  "MONDAY",
  "TUESDAY",
  "WEDNESDAY",
  "THURSDAY",
  "FRIDAY",
  "SATURDAY",
  "SUNDAY",
] as const;

function dayLabel(day: string) {
  return day.charAt(0) + day.slice(1).toLowerCase();
}

/* -------------------------------------------------------------------------- */
/*  Main component                                                            */
/* -------------------------------------------------------------------------- */

export function RoutinesManager() {
  const queryClient = useQueryClient();
  const router = useRouter();
  const toast = useToast();
  const [editRoutine, setEditRoutine] = useState<Routine | null>(null);
  const [routineToDelete, setRoutineToDelete] = useState<Routine | null>(null);
  // An id, not a copy: the dialog reads the routine from the query so the
  // link state updates in place.
  const isDemo = useIsDemo();
  const [routineToShareId, setRoutineToShareId] = useState<string | null>(null);
  // saveRoutine is a plain async function (not a mutation), so it drives its
  // own pending flag to light up the form's submit button loader.
  const [saving, setSaving] = useState(false);

  const { data: templates = [] } = useQuery<Template[]>({
    queryKey: queryKeys.templates,
    queryFn: () => api.get<Template[]>("/api/templates"),
  });

  const { data: routines = [], isLoading } = useQuery<Routine[]>({
    queryKey: queryKeys.routines,
    queryFn: () => api.get<Routine[]>("/api/routines"),
  });

  // Every routine mutation invalidates queryKeys.routineToday — the SAME key
  // the dashboard's "Today's Workout" agenda subscribes to. Before Phase 4
  // this was ["routines-today"] while the dashboard read ["dash", "agenda"],
  // so an edit never refreshed the agenda. The shared key makes that
  // impossible.
  const activateMutation = useMutation({
    mutationFn: (routineId: string) =>
      api.post("/api/routines/active", { routineId }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.routines });
      queryClient.invalidateQueries({ queryKey: queryKeys.routineToday });
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (routineId: string) => api.del(`/api/routines/${routineId}`),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.routines });
      queryClient.invalidateQueries({ queryKey: queryKeys.routineToday });
    },
  });

  const saveRoutine = async (data: {
    name: string;
    startDay: string;
    summaryDay: string;
    days: RoutineDay[];
  }) => {
    setSaving(true);
    try {
      if (editRoutine) {
        await api.put(`/api/routines/${editRoutine.id}`, data);
      } else {
        await api.post("/api/routines", data);
      }
      setEditRoutine(null);
      queryClient.invalidateQueries({ queryKey: queryKeys.routines });
      queryClient.invalidateQueries({ queryKey: queryKeys.routineToday });
      toast.success(editRoutine ? "Routine updated." : "Routine created.");
    } catch (error) {
      // Surface the failure — a silent swallow here would leave the user
      // thinking the save worked and navigating away to lose their edits.
      toast.error(
        getApiErrorMessage(
          error,
          "Could not save the routine. Please try again.",
        ),
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="flex flex-col gap-8">
      {/* Header */}
      <div className="flex flex-col gap-3">
        <div className="flex items-center gap-2 text-sm text-[#94a3b8]">
          <Link
            href="/dashboard"
            className="font-medium text-[#eeff00] transition hover:opacity-80"
          >
            ← Back to dashboard
          </Link>
        </div>
        <h1 className="font-heading text-3xl font-bold tracking-tight text-white sm:text-4xl">
          Weekly routine
        </h1>
        <p className="max-w-2xl text-sm leading-7 text-[#94a3b8] sm:text-base">
          Set up a weekly training schedule. Assign templates to each day, mark
          rest days, and your dashboard will show what&apos;s on the agenda.
        </p>
      </div>

      {/* Create / Edit form */}
      <RoutineForm
        key={editRoutine?.id ?? "new"}
        templates={templates}
        initial={editRoutine}
        onSave={saveRoutine}
        onCancel={() => setEditRoutine(null)}
        pending={saving}
      />

      {/* Routine list */}
      {isLoading ? (
        <SkeletonCard />
      ) : routines.length > 0 ? (
        <div className="space-y-4">
          {routines.map((routine) => (
            <div
              key={routine.id}
              className="rounded-2xl border border-white/10 bg-[#131921]/60 p-5"
            >
              {/* Title gets the full width on phones; the buttons drop below
                  it instead of squeezing it into a narrow column. */}
              <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
                    <h3 className="font-heading min-w-0 text-lg font-bold tracking-tight break-words text-white">
                      {routine.name}
                    </h3>
                    {routine.isActive && (
                      <span className="shrink-0 rounded-full border border-[#eeff00]/20 bg-[#eeff00]/10 px-2.5 py-0.5 text-xs font-medium text-[#eeff00]">
                        Active
                      </span>
                    )}
                  </div>
                  <p className="mt-1 text-sm text-[#94a3b8]">
                    Start: {dayLabel(routine.startDay)} &middot; Summary:{" "}
                    {dayLabel(routine.summaryDay)}
                  </p>
                </div>
                <div className="flex shrink-0 flex-wrap gap-2">
                  {!routine.isActive && (
                    <button
                      type="button"
                      onClick={() => activateMutation.mutate(routine.id)}
                      disabled={activateMutation.isPending}
                      aria-busy={activateMutation.isPending}
                      aria-label="Activate routine"
                      className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-[#eeff00]/20 bg-[#eeff00]/10 px-3 py-1.5 text-xs font-medium text-[#eeff00] transition hover:bg-[#eeff00]/20 disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      {/* Only the card that was tapped shows the spinner. */}
                      {activateMutation.isPending &&
                      activateMutation.variables === routine.id ? (
                        <LoadingDots />
                      ) : (
                        <>
                          <Play className="h-3 w-3 fill-current" />
                          Activate
                        </>
                      )}
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      setEditRoutine(routine);
                      // The form is at the top of the page; on a phone the
                      // card's Edit is a screen or two below it.
                      requestAnimationFrame(() =>
                        document
                          .getElementById("routine-form")
                          ?.scrollIntoView({
                            behavior: "smooth",
                            block: "start",
                          }),
                      );
                    }}
                    className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-white/10 bg-white/5 px-3 py-1.5 text-xs font-medium text-white transition hover:bg-white/10"
                  >
                    <Pencil className="h-3 w-3" />
                    Edit
                  </button>
                  {/* Share links are off in the demo (the API refuses too). */}
                  {!isDemo && (
                    <button
                      type="button"
                      onClick={() => setRoutineToShareId(routine.id)}
                      className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-white/10 bg-white/5 px-3 py-1.5 text-xs font-medium text-white transition hover:bg-white/10"
                    >
                      <Share2 className="h-3 w-3" />
                      {routine.shareCode ? "Shared" : "Share"}
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setRoutineToDelete(routine)}
                    aria-label={`Delete ${routine.name}`}
                    className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-red-500/30 bg-red-500/10 px-2.5 py-1.5 text-xs font-medium text-red-400 transition hover:bg-red-500/20 sm:px-3"
                  >
                    <Trash2 className="h-3 w-3" />
                    {/* Icon-only on phones so four buttons fit one row. */}
                    <span className="hidden sm:inline">Delete</span>
                  </button>
                </div>
              </div>

              <div className="mt-4 flex flex-wrap gap-2">
                {routine.days.map((day) => (
                  <span
                    key={day.dayOfWeek}
                    className={`rounded-full border px-2.5 py-0.5 text-xs font-medium ${
                      day.isRestDay
                        ? "border-white/10 bg-white/5 text-[#94a3b8]"
                        : "border-[#eeff00]/20 bg-[#eeff00]/10 text-[#eeff00]"
                    }`}
                  >
                    {dayLabel(day.dayOfWeek)}
                    {!day.isRestDay && day.workoutTemplate && (
                      <>: {day.workoutTemplate.name}</>
                    )}
                    {day.isRestDay && <>: Rest</>}
                  </span>
                ))}
              </div>
            </div>
          ))}
        </div>
      ) : (
        <EmptyState
          title="No routines yet"
          message="Fill out the form above, or pick a ready-made program that sets up your week for you."
          action={{
            label: "Browse programs",
            onClick: () => router.push("/workouts/programs"),
          }}
        />
      )}

      {/* Back link */}

      <ShareLinkDialog
        kind="routine"
        item={routines.find((r) => r.id === routineToShareId) ?? null}
        onOpenChange={(open) => {
          if (!open) setRoutineToShareId(null);
        }}
      />

      <ConfirmDialog
        open={routineToDelete !== null}
        onOpenChange={(open) => {
          if (!open) setRoutineToDelete(null);
        }}
        title="Delete this routine?"
        description="This permanently removes the routine and its weekly schedule. This action cannot be undone."
        confirmLabel="Delete"
        onConfirm={() => {
          if (routineToDelete) {
            deleteMutation.mutate(routineToDelete.id);
          }
          setRoutineToDelete(null);
        }}
      />
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/*  Routine form                                                              */
/* -------------------------------------------------------------------------- */

function RoutineForm({
  templates,
  initial,
  onSave,
  onCancel,
  pending,
}: {
  templates: Template[];
  initial: Routine | null;
  onSave: (data: {
    name: string;
    startDay: string;
    summaryDay: string;
    days: RoutineDay[];
  }) => void;
  onCancel: () => void;
  pending: boolean;
}) {
  const [name, setName] = useState(initial?.name ?? "");
  const [startDay, setStartDay] = useState(initial?.startDay ?? "MONDAY");
  const [summaryDay, setSummaryDay] = useState(initial?.summaryDay ?? "SUNDAY");
  // Always all seven days: a routine stored with fewer (old data, a copied
  // routine) used to show only those, with no way to add the rest.
  const [days, setDays] = useState<RoutineDay[]>(() =>
    DAYS_OF_WEEK.map((d) => {
      const saved = initial?.days.find((day) => day.dayOfWeek === d);
      return saved
        ? {
            dayOfWeek: d,
            templateId: saved.templateId,
            isRestDay: saved.isRestDay,
          }
        : {
            dayOfWeek: d,
            templateId: null,
            isRestDay: initial ? true : d === "SUNDAY",
          };
    }),
  );

  const allDaysFilled = days.every((d) => d.isRestDay || d.templateId);
  const hasChanges = name.trim().length > 0;

  const updateDay = (dayOfWeek: string, updates: Partial<RoutineDay>) => {
    setDays((prev) =>
      prev.map((d) => (d.dayOfWeek === dayOfWeek ? { ...d, ...updates } : d)),
    );
  };

  return (
    <section
      id="routine-form"
      className="scroll-mt-6 rounded-2xl border border-white/10 bg-[#131921]/60 p-6"
    >
      <h2 className="font-heading text-xl font-bold tracking-tight text-white">
        {initial ? `Edit: ${initial.name}` : "Create new routine"}
      </h2>
      <p className="mt-1 text-sm text-[#94a3b8]">
        {initial
          ? "Update the routine name, day assignments, or template selections."
          : "Give your routine a name and assign a template to each day of the week."}
      </p>

      <div className="mt-5 grid gap-4 sm:grid-cols-3">
        <div>
          <label className="mb-1 block text-sm font-medium text-white">
            Routine name
          </label>
          <input
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="e.g. Upper/Lower Split"
            className="w-full rounded-xl border border-white/10 bg-[#131921]/60 px-4 py-3 text-sm text-white transition outline-none placeholder:text-[#475569] focus:border-[#eeff00]"
          />
        </div>
        <div>
          <label className="mb-1 block text-sm font-medium text-white">
            Start day
          </label>
          <GlassSelect
            value={startDay}
            onChange={setStartDay}
            options={DAYS_OF_WEEK.map((d) => ({
              value: d,
              label: dayLabel(d),
            }))}
          />
        </div>
        <div>
          <label className="mb-1 block text-sm font-medium text-white">
            Summary day
          </label>
          <GlassSelect
            value={summaryDay}
            onChange={setSummaryDay}
            options={DAYS_OF_WEEK.map((d) => ({
              value: d,
              label: dayLabel(d),
            }))}
          />
        </div>
      </div>

      <div className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {days.map((day) => (
          <div
            key={day.dayOfWeek}
            className={`rounded-xl border p-3 ${
              day.isRestDay
                ? "border-white/10 bg-white/5"
                : "border-white/10 bg-[#131921]/60"
            }`}
          >
            <p className="text-sm font-semibold text-white">
              {dayLabel(day.dayOfWeek)}
            </p>

            <label className="mt-2 flex cursor-pointer items-center gap-2 text-xs text-[#94a3b8]">
              <input
                type="checkbox"
                checked={day.isRestDay}
                onChange={(e) =>
                  updateDay(day.dayOfWeek, {
                    isRestDay: e.target.checked,
                    templateId: e.target.checked ? null : day.templateId,
                  })
                }
                className="cursor-pointer accent-[#eeff00]"
              />
              Rest day
            </label>

            {!day.isRestDay && (
              <GlassSelect
                value={day.templateId ?? ""}
                onChange={(value) =>
                  updateDay(day.dayOfWeek, { templateId: value || null })
                }
                placeholder="— Select template —"
                options={templates.map((t) => ({
                  value: t.id,
                  label: t.name,
                }))}
                className="mt-2 px-2 py-1.5 text-xs"
              />
            )}
          </div>
        ))}
      </div>

      <div className="mt-5 flex gap-3">
        <button
          disabled={!hasChanges || !allDaysFilled || pending}
          aria-busy={pending}
          aria-label={initial ? "Save changes" : "Create routine"}
          onClick={() =>
            onSave({
              name: name.trim(),
              startDay,
              summaryDay,
              days: days.map((d) => ({
                dayOfWeek: d.dayOfWeek,
                templateId: d.isRestDay ? null : d.templateId,
                isRestDay: d.isRestDay,
              })),
            })
          }
          className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-[#eeff00]/20 bg-[#eeff00]/10 px-4 py-2 text-sm font-medium text-[#eeff00] transition hover:bg-[#eeff00]/20 disabled:cursor-not-allowed disabled:opacity-40"
        >
          {pending ? (
            <LoadingDots />
          ) : initial ? (
            "Save changes"
          ) : (
            "Create routine"
          )}
        </button>
        {initial && (
          <button
            onClick={onCancel}
            className="cursor-pointer rounded-xl border border-white/10 bg-white/5 px-4 py-2 text-sm font-medium text-white transition hover:bg-white/10"
          >
            Cancel
          </button>
        )}
      </div>
    </section>
  );
}
