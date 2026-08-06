"use client";

import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import Link from "next/link";
import { Play, Pencil, Trash2 } from "lucide-react";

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

async function fetchJson<T>(url: string): Promise<T> {
  const res = await fetch(url);
  if (!res.ok) throw new Error("Request failed");
  return res.json() as Promise<T>;
}

/* -------------------------------------------------------------------------- */
/*  Main component                                                            */
/* -------------------------------------------------------------------------- */

export function RoutinesManager() {
  const queryClient = useQueryClient();
  const [editRoutine, setEditRoutine] = useState<Routine | null>(null);

  const { data: templates = [] } = useQuery<Template[]>({
    queryKey: ["templates"],
    queryFn: () => fetchJson("/api/templates"),
  });

  const { data: routines = [], isLoading } = useQuery<Routine[]>({
    queryKey: ["routines"],
    queryFn: () => fetchJson("/api/routines"),
  });

  const activateMutation = useMutation({
    mutationFn: (routineId: string) =>
      fetch("/api/routines/active", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ routineId }),
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["routines"] });
      queryClient.invalidateQueries({ queryKey: ["routines-today"] });
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (routineId: string) =>
      fetch(`/api/routines/${routineId}`, { method: "DELETE" }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["routines"] });
      queryClient.invalidateQueries({ queryKey: ["routines-today"] });
    },
  });

  const saveRoutine = async (data: {
    name: string;
    startDay: string;
    summaryDay: string;
    days: RoutineDay[];
  }) => {
    const url = editRoutine
      ? `/api/routines/${editRoutine.id}`
      : "/api/routines";
    const method = editRoutine ? "PUT" : "POST";

    const res = await fetch(url, {
      method,
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(data),
    });

    if (res.ok) {
      setEditRoutine(null);
      queryClient.invalidateQueries({ queryKey: ["routines"] });
      queryClient.invalidateQueries({ queryKey: ["routines-today"] });
    }
  };

  return (
    <div className="flex flex-col gap-8">
      {/* Header */}
      <div className="flex flex-col gap-3">
        <p className="text-xs font-semibold tracking-[0.24em] text-[#eeff00] uppercase">
          Weekly split
        </p>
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
      />

      {/* Routine list */}
      {isLoading ? (
        <div className="rounded-2xl border border-white/10 bg-white/5 p-5 text-sm text-[#94a3b8]">
          Loading routines...
        </div>
      ) : routines.length > 0 ? (
        <div className="space-y-4">
          {routines.map((routine) => (
            <div
              key={routine.id}
              className="rounded-2xl border border-white/10 bg-[#131921]/60 p-5 backdrop-blur-md"
            >
              <div className="flex items-start justify-between gap-3">
                <div>
                  <div className="flex items-center gap-3">
                    <h3 className="font-heading text-lg font-bold tracking-tight text-white">
                      {routine.name}
                    </h3>
                    {routine.isActive && (
                      <span className="rounded-full border border-[#eeff00]/20 bg-[#eeff00]/10 px-2.5 py-0.5 text-xs font-medium text-[#eeff00]">
                        Active
                      </span>
                    )}
                  </div>
                  <p className="mt-1 text-sm text-[#94a3b8]">
                    Start: {dayLabel(routine.startDay)} &middot; Summary:{" "}
                    {dayLabel(routine.summaryDay)}
                  </p>
                </div>
                <div className="flex shrink-0 gap-2">
                  {!routine.isActive && (
                    <button
                      onClick={() => activateMutation.mutate(routine.id)}
                      className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-[#eeff00]/20 bg-[#eeff00]/10 px-3 py-1.5 text-xs font-medium text-[#eeff00] transition hover:bg-[#eeff00]/20"
                    >
                      <Play className="h-3 w-3 fill-current" />
                      Activate
                    </button>
                  )}
                  <button
                    onClick={() => setEditRoutine(routine)}
                    className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-white/10 bg-white/5 px-3 py-1.5 text-xs font-medium text-white transition hover:bg-white/10"
                  >
                    <Pencil className="h-3 w-3" />
                    Edit
                  </button>
                  <button
                    onClick={() => {
                      if (confirm("Delete this routine?"))
                        deleteMutation.mutate(routine.id);
                    }}
                    className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-1.5 text-xs font-medium text-red-400 transition hover:bg-red-500/20"
                  >
                    <Trash2 className="h-3 w-3" />
                    Delete
                  </button>
                </div>
              </div>

              <div className="mt-4 flex flex-wrap gap-2">
                {routine.days.map((day) => (
                  <span
                    key={day.dayOfWeek}
                    className={`rounded-full border px-2.5 py-0.5 text-xs font-medium ${
                      day.isRestDay
                        ? "border-white/10 bg-white/5 text-[#475569]"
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
        <div className="rounded-2xl border border-dashed border-white/10 bg-white/5 p-8 text-center">
          <p className="text-sm text-[#94a3b8]">
            No routines yet. Fill out the form above to create your first weekly
            schedule.
          </p>
        </div>
      )}

      {/* Back link */}
      <div className="flex items-center gap-2 text-sm text-[#94a3b8]">
        <Link
          href="/dashboard"
          className="font-medium text-[#eeff00] transition hover:opacity-80"
        >
          Back to dashboard
        </Link>
      </div>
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
}) {
  const [name, setName] = useState(initial?.name ?? "");
  const [startDay, setStartDay] = useState(initial?.startDay ?? "MONDAY");
  const [summaryDay, setSummaryDay] = useState(initial?.summaryDay ?? "SUNDAY");
  const [days, setDays] = useState<RoutineDay[]>(
    initial?.days ??
      DAYS_OF_WEEK.map((d) => ({
        dayOfWeek: d,
        templateId: null,
        isRestDay: d === "SUNDAY",
      })),
  );

  const allDaysFilled = days.every((d) => d.isRestDay || d.templateId);
  const hasChanges = name.trim().length > 0;

  const updateDay = (dayOfWeek: string, updates: Partial<RoutineDay>) => {
    setDays((prev) =>
      prev.map((d) => (d.dayOfWeek === dayOfWeek ? { ...d, ...updates } : d)),
    );
  };

  return (
    <section className="rounded-2xl border border-white/10 bg-[#131921]/60 p-6 backdrop-blur-md">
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
            className="w-full rounded-xl border border-white/10 bg-[#131921]/60 px-4 py-3 text-sm text-white backdrop-blur-md transition outline-none placeholder:text-[#475569] focus:border-[#eeff00]"
          />
        </div>
        <div>
          <label className="mb-1 block text-sm font-medium text-white">
            Start day
          </label>
          <select
            value={startDay}
            onChange={(e) => setStartDay(e.target.value)}
            className="w-full rounded-xl border border-white/10 bg-[#131921]/60 px-4 py-3 text-sm text-white backdrop-blur-md transition outline-none focus:border-[#eeff00]"
          >
            {DAYS_OF_WEEK.map((d) => (
              <option key={d} value={d}>
                {dayLabel(d)}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className="mb-1 block text-sm font-medium text-white">
            Summary day
          </label>
          <select
            value={summaryDay}
            onChange={(e) => setSummaryDay(e.target.value)}
            className="w-full rounded-xl border border-white/10 bg-[#131921]/60 px-4 py-3 text-sm text-white backdrop-blur-md transition outline-none focus:border-[#eeff00]"
          >
            {DAYS_OF_WEEK.map((d) => (
              <option key={d} value={d}>
                {dayLabel(d)}
              </option>
            ))}
          </select>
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
              <select
                value={day.templateId ?? ""}
                onChange={(e) =>
                  updateDay(day.dayOfWeek, {
                    templateId: e.target.value || null,
                  })
                }
                className="mt-2 w-full rounded-lg border border-white/10 bg-[#131921]/60 px-2 py-1.5 text-xs text-white outline-none focus:border-[#eeff00]"
              >
                <option value="">— Select template —</option>
                {templates.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name}
                  </option>
                ))}
              </select>
            )}
          </div>
        ))}
      </div>

      <div className="mt-5 flex gap-3">
        <button
          disabled={!hasChanges || !allDaysFilled}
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
          className="cursor-pointer rounded-xl border border-[#eeff00]/20 bg-[#eeff00]/10 px-4 py-2 text-sm font-medium text-[#eeff00] transition hover:bg-[#eeff00]/20 disabled:cursor-not-allowed disabled:opacity-40"
        >
          {initial ? "Save changes" : "Create routine"}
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
