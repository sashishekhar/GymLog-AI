"use client";

import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { BatteryCharging, HeartPulse, X } from "lucide-react";

import { GlassSelect } from "@/components/ui/glass-select";
import { DatePicker } from "@/components/ui/date-picker";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { LoadingDots } from "@/components/ui/loading-dots";
import { useToast } from "@/components/ui/toast";
import { api, getApiErrorMessage } from "@/lib/api";
import { queryKeys } from "@/lib/query-keys";
import { toLocalDateKey, tzOffset } from "@/lib/utils";
import {
  INJURY_REGIONS,
  REGION_EXAMPLES,
  REGION_LABELS,
  type InjuryRegion,
} from "@/lib/injuries";
import { DELOAD_INTENSITY_CUTS, DELOAD_VOLUME_CUTS } from "@/lib/deload";

type Injury = { id: string; region: InjuryRegion; note: string | null };
type Deload = {
  id: string;
  startDate: string;
  endDate: string;
  volumeCut: number;
  intensityCut: number;
};

const card =
  "rounded-2xl border border-white/10 bg-[#131921]/60 p-6 backdrop-blur-md";
const fieldLabel = "text-sm font-medium text-white";

/** "2026-10-12" → "Mon, Oct 12" without timezone drift. */
function prettyDate(key: string): string {
  const [y, m, d] = key.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d)).toLocaleDateString("en-US", {
    weekday: "short",
    month: "short",
    day: "numeric",
    timeZone: "UTC",
  });
}

/** Next Monday (or today if it is Monday), as a local date key. */
function nextMonday(): string {
  const d = new Date();
  d.setDate(d.getDate() + ((8 - d.getDay()) % 7));
  return toLocalDateKey(d);
}

/**
 * Injury profile + deload scheduling — the two ways the plan bends without
 * editing any template. Both take effect when a workout STARTS.
 */
export function TrainingAdjustments() {
  const queryClient = useQueryClient();
  const toast = useToast();

  const injuries = useQuery<Injury[]>({
    queryKey: queryKeys.injuries,
    queryFn: () => api.get<Injury[]>("/api/injuries"),
  });
  const deloads = useQuery<Deload[]>({
    queryKey: queryKeys.deloads,
    queryFn: () => api.get<Deload[]>(`/api/deloads?tz=${tzOffset()}`),
  });

  // ── Injuries ──
  const active = injuries.data ?? [];
  const available = INJURY_REGIONS.filter(
    (r) => !active.some((i) => i.region === r),
  );
  const [region, setRegion] = useState<string>("");
  const [note, setNote] = useState("");
  const chosenRegion = (
    available.includes(region as InjuryRegion) ? region : available[0]
  ) as InjuryRegion | undefined;

  const addInjury = useMutation({
    mutationFn: () =>
      api.post("/api/injuries", {
        region: chosenRegion,
        note: note.trim() || undefined,
      }),
    onSuccess: () => {
      toast.success(
        `${REGION_LABELS[chosenRegion!]} added. Workouts you start will avoid it.`,
      );
      setNote("");
      setRegion("");
      void queryClient.invalidateQueries({ queryKey: queryKeys.injuries });
    },
    onError: (error) =>
      toast.error(getApiErrorMessage(error, "Could not add it.")),
  });
  const healInjury = useMutation({
    mutationFn: (id: string) => api.del(`/api/injuries?id=${id}`),
    onSuccess: () => {
      toast.success("Marked as healed. Your normal exercises are back.");
      void queryClient.invalidateQueries({ queryKey: queryKeys.injuries });
    },
    onError: (error) =>
      toast.error(getApiErrorMessage(error, "Could not update it.")),
  });

  // ── Deloads ──
  const [startDate, setStartDate] = useState(nextMonday);
  const [weeks, setWeeks] = useState("1");
  const [volumeCut, setVolumeCut] = useState("40");
  const [intensityCut, setIntensityCut] = useState("10");
  const [toCancel, setToCancel] = useState<Deload | null>(null);

  const schedule = useMutation({
    mutationFn: () =>
      api.post(`/api/deloads?tz=${tzOffset()}`, {
        startDate,
        weeks: Number(weeks),
        volumeCut: Number(volumeCut),
        intensityCut: Number(intensityCut),
      }),
    onSuccess: () => {
      toast.success("Deload scheduled.");
      void queryClient.invalidateQueries({ queryKey: queryKeys.deloads });
      void queryClient.invalidateQueries({ queryKey: queryKeys.routineToday });
    },
    onError: (error) =>
      toast.error(getApiErrorMessage(error, "Could not schedule it.")),
  });
  const cancel = useMutation({
    mutationFn: (id: string) => api.del(`/api/deloads?id=${id}`),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.deloads });
      void queryClient.invalidateQueries({ queryKey: queryKeys.routineToday });
    },
    onError: (error) =>
      toast.error(getApiErrorMessage(error, "Could not cancel it.")),
  });

  const today = toLocalDateKey(new Date());

  return (
    <section id="adjustments" className="space-y-4">
      <div>
        <h2 className="font-heading text-2xl font-bold tracking-tight text-white">
          Training adjustments
        </h2>
        <p className="mt-1 text-sm text-[#94a3b8]">
          Bend the plan without editing your templates. Changes apply to
          workouts you start from now on.
        </p>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        {/* Injury profile */}
        <div className={card}>
          <div className="mb-4 flex items-start gap-3">
            <div className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-[#eeff00]/10">
              <HeartPulse className="h-5 w-5 text-[#eeff00]" aria-hidden />
            </div>
            <div>
              <h3 className="font-heading text-lg font-bold text-white">
                Injury profile
              </h3>
              <p className="mt-1 text-sm text-[#94a3b8]">
                Flag a sore area and lifts that load it are swapped for safer
                ones when a workout starts. If there&apos;s no good swap, the
                lift stays with a warning.
              </p>
            </div>
          </div>

          {active.length > 0 && (
            <ul className="mb-4 space-y-2">
              {active.map((injury) => (
                <li
                  key={injury.id}
                  className="flex items-start justify-between gap-3 rounded-xl border border-amber-400/20 bg-amber-400/5 px-3 py-2.5"
                >
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-white">
                      {REGION_LABELS[injury.region]}
                      {injury.note && (
                        <span className="font-normal text-[#94a3b8]">
                          {" "}
                          · {injury.note}
                        </span>
                      )}
                    </p>
                    <p className="mt-0.5 text-xs text-[#94a3b8]">
                      {REGION_EXAMPLES[injury.region]}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => healInjury.mutate(injury.id)}
                    disabled={healInjury.isPending}
                    className="shrink-0 cursor-pointer rounded-lg border border-white/10 bg-white/5 px-3 py-1.5 text-xs font-semibold text-white transition hover:border-[#eeff00]/40 hover:text-[#eeff00] disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    Healed
                  </button>
                </li>
              ))}
            </ul>
          )}

          {chosenRegion ? (
            <form
              className="space-y-3"
              onSubmit={(event) => {
                event.preventDefault();
                addInjury.mutate();
              }}
            >
              <div className="grid gap-3 sm:grid-cols-2">
                <label className={fieldLabel}>
                  Area
                  <GlassSelect
                    value={chosenRegion}
                    onChange={setRegion}
                    options={available.map((r) => ({
                      value: r,
                      label: REGION_LABELS[r],
                    }))}
                    className="mt-1"
                  />
                </label>
                <label className={fieldLabel}>
                  Note{" "}
                  <span className="font-normal text-[#94a3b8]">· optional</span>
                  <input
                    value={note}
                    onChange={(event) => setNote(event.target.value)}
                    maxLength={200}
                    placeholder="e.g. tweaked deadlifting"
                    className="mt-1 w-full rounded-xl border border-white/10 bg-[#131921]/60 px-4 py-3 text-sm text-white outline-none placeholder:text-[#475569] focus:border-[#eeff00]"
                  />
                </label>
              </div>
              <p className="text-xs text-[#94a3b8]">
                Swaps: {REGION_EXAMPLES[chosenRegion]}
              </p>
              <button
                type="submit"
                disabled={addInjury.isPending}
                aria-busy={addInjury.isPending}
                className="glass-button-lime inline-flex cursor-pointer items-center gap-2 px-5 py-2.5 text-sm disabled:cursor-not-allowed disabled:opacity-50"
              >
                {addInjury.isPending ? <LoadingDots /> : "Add to profile"}
              </button>
            </form>
          ) : (
            <p className="text-sm text-[#94a3b8]">Every area is flagged.</p>
          )}
        </div>

        {/* Deload weeks */}
        <div className={card}>
          <div className="mb-4 flex items-start gap-3">
            <div className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-[#eeff00]/10">
              <BatteryCharging className="h-5 w-5 text-[#eeff00]" aria-hidden />
            </div>
            <div>
              <h3 className="font-heading text-lg font-bold text-white">
                Deload weeks
              </h3>
              <p className="mt-1 text-sm text-[#94a3b8]">
                Planned recovery: workouts started in a deload week keep the
                same exercises with fewer sets, less weight, and effort capped
                at RPE 7.
              </p>
            </div>
          </div>

          {(deloads.data ?? []).length > 0 && (
            <ul className="mb-4 space-y-2">
              {deloads.data!.map((d) => {
                const current = d.startDate <= today && today <= d.endDate;
                return (
                  <li
                    key={d.id}
                    className="flex items-center justify-between gap-3 rounded-xl border border-white/10 bg-white/5 px-3 py-2.5"
                  >
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                        <p className="text-sm font-semibold text-white">
                          {prettyDate(d.startDate)} – {prettyDate(d.endDate)}
                        </p>
                        {current && (
                          <span className="rounded-full bg-[#eeff00]/15 px-2 py-0.5 text-[10px] font-bold tracking-wider text-[#eeff00] uppercase">
                            This week
                          </span>
                        )}
                      </div>
                      <p className="mt-0.5 text-xs text-[#94a3b8]">
                        {d.volumeCut}% fewer sets
                        {d.intensityCut > 0
                          ? ` · ${d.intensityCut}% lighter`
                          : " · same weights"}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setToCancel(d)}
                      aria-label="Cancel deload"
                      className="-mr-1.5 shrink-0 cursor-pointer rounded-lg p-1.5 text-[#94a3b8] transition hover:bg-red-500/10 hover:text-red-400"
                    >
                      <X className="h-4 w-4" />
                    </button>
                  </li>
                );
              })}
            </ul>
          )}

          <form
            className="space-y-3"
            onSubmit={(event) => {
              event.preventDefault();
              schedule.mutate();
            }}
          >
            <div className="grid gap-3 sm:grid-cols-2">
              <label className={fieldLabel}>
                Starts
                <span className="mt-1 block">
                  <DatePicker
                    value={startDate}
                    onChange={(v) => setStartDate(v.slice(0, 10))}
                  />
                </span>
              </label>
              <label className={fieldLabel}>
                Length
                <GlassSelect
                  value={weeks}
                  onChange={setWeeks}
                  options={[
                    { value: "1", label: "1 week" },
                    { value: "2", label: "2 weeks" },
                  ]}
                  className="mt-1"
                />
              </label>
              <label className={fieldLabel}>
                Sets
                <GlassSelect
                  value={volumeCut}
                  onChange={setVolumeCut}
                  options={DELOAD_VOLUME_CUTS.map((v) => ({
                    value: String(v),
                    label: `${v}% fewer`,
                  }))}
                  className="mt-1"
                />
              </label>
              <label className={fieldLabel}>
                Weight
                <GlassSelect
                  value={intensityCut}
                  onChange={setIntensityCut}
                  options={DELOAD_INTENSITY_CUTS.map((v) => ({
                    value: String(v),
                    label: v === 0 ? "Same weight" : `${v}% lighter`,
                  }))}
                  className="mt-1"
                />
              </label>
            </div>
            <button
              type="submit"
              disabled={schedule.isPending || startDate < today}
              aria-busy={schedule.isPending}
              className="glass-button-lime inline-flex cursor-pointer items-center gap-2 px-5 py-2.5 text-sm disabled:cursor-not-allowed disabled:opacity-50"
            >
              {schedule.isPending ? <LoadingDots /> : "Schedule deload"}
            </button>
          </form>
        </div>
      </div>

      <ConfirmDialog
        open={toCancel !== null}
        onOpenChange={(open) => !open && setToCancel(null)}
        title="Cancel this deload?"
        description="Workouts you start in those dates will use your normal plan. Workouts already started keep their deload targets."
        confirmLabel="Cancel deload"
        cancelLabel="Keep it"
        destructive
        onConfirm={() => {
          if (toCancel) cancel.mutate(toCancel.id);
          setToCancel(null);
        }}
      />
    </section>
  );
}
