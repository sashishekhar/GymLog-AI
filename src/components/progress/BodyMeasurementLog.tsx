"use client";

import React from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Controller, useForm } from "react-hook-form";
import * as z from "zod";

import { DatePicker, toDefaultValue } from "@/components/ui/date-picker";
import { SkeletonCard } from "@/components/ui/skeleton";
import { EmptyState } from "@/components/ui/empty-state";
import { LoadingDots } from "@/components/ui/loading-dots";
import { queryKeys } from "@/lib/query-keys";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { api } from "@/lib/api";
import dynamic from "next/dynamic";

// Recharts is heavy and only used for the chart; lazy-load it so it stays out
// of the page's initial JS bundle. The form + list render immediately.
const BodyMeasurementChart = dynamic(() => import("./BodyMeasurementChart"), {
  ssr: false,
  loading: () => <SkeletonCard className="h-64 w-full" />,
});

type NumericValue = number | string | null;

interface BodyMeasurementEntry {
  id: string;
  userId: string;
  notes: string | null;
  chestCm: NumericValue;
  waistCm: NumericValue;
  armsCm: NumericValue;
  thighsCm: NumericValue;
  shouldersCm: NumericValue;
  loggedAt: string;
  createdAt: string;
  updatedAt: string;
}

const bodyMeasurementFormSchema = z
  .object({
    chestCm: z.preprocess(
      (val) => (val === "" || val === null ? undefined : Number(val)),
      z.number().positive().optional(),
    ),
    waistCm: z.preprocess(
      (val) => (val === "" || val === null ? undefined : Number(val)),
      z.number().positive().optional(),
    ),
    armsCm: z.preprocess(
      (val) => (val === "" || val === null ? undefined : Number(val)),
      z.number().positive().optional(),
    ),
    thighsCm: z.preprocess(
      (val) => (val === "" || val === null ? undefined : Number(val)),
      z.number().positive().optional(),
    ),
    shouldersCm: z.preprocess(
      (val) => (val === "" || val === null ? undefined : Number(val)),
      z.number().positive().optional(),
    ),
    loggedAt: z.string().min(1, "Date is required"),
    notes: z.string().optional(),
  })
  .refine(
    (data) =>
      data.chestCm !== undefined ||
      data.waistCm !== undefined ||
      data.armsCm !== undefined ||
      data.thighsCm !== undefined ||
      data.shouldersCm !== undefined,
    {
      message: "At least one measurement must be provided",
      path: ["chestCm"],
    },
  );

type BodyMeasurementFormValues = {
  chestCm?: number;
  waistCm?: number;
  armsCm?: number;
  thighsCm?: number;
  shouldersCm?: number;
  loggedAt: string;
  notes?: string;
};

const BodyMeasurementLog = () => {
  const queryClient = useQueryClient();

  const { data: bodyMeasurements, isLoading } = useQuery<
    BodyMeasurementEntry[]
  >({
    queryKey: ["bodyMeasurements"],
    queryFn: async () => {
      const response = await fetch("/api/body-measurement");
      if (!response.ok) {
        throw new Error("Failed to fetch body measurements");
      }
      return response.json();
    },
  });

  // A mistyped entry used to be permanent; the latest one can now be
  // removed (repeat to remove older ones).
  const [confirmDelete, setConfirmDelete] = React.useState(false);
  const deleteMutation = useMutation({
    mutationFn: (id: string) => api.del(`/api/body-measurement?id=${id}`),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["bodyMeasurements"] });
      queryClient.invalidateQueries({ queryKey: queryKeys.analytics.all });
    },
  });

  const mutation = useMutation({
    mutationFn: async (newMeasurementLog: BodyMeasurementFormValues) => {
      const response = await fetch("/api/body-measurement", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify(newMeasurementLog),
      });

      if (!response.ok) {
        throw new Error("Failed to add body measurement log");
      }

      return response.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["bodyMeasurements"] });
      // Latest measurement feeds the analytics overview.
      queryClient.invalidateQueries({ queryKey: queryKeys.analytics.all });
    },
  });

  const {
    register,
    handleSubmit,
    reset,
    setError,
    control,
    formState: { errors },
  } = useForm<BodyMeasurementFormValues>({
    defaultValues: {
      loggedAt: toDefaultValue(),
    },
  });

  const inputClasses =
    "w-full rounded-xl border border-white/10 bg-[#131921]/60 px-4 py-3 text-sm text-white backdrop-blur-md transition outline-none placeholder:text-[#475569] focus:border-[#eeff00]";

  const onSubmit = (data: BodyMeasurementFormValues) => {
    const validated = bodyMeasurementFormSchema.safeParse(data);

    if (!validated.success) {
      const fieldErrors = validated.error.flatten().fieldErrors;
      if (fieldErrors.chestCm?.[0]) {
        setError("chestCm", {
          type: "manual",
          message: fieldErrors.chestCm[0],
        });
      }
      if (fieldErrors.waistCm?.[0]) {
        setError("waistCm", {
          type: "manual",
          message: fieldErrors.waistCm[0],
        });
      }
      if (fieldErrors.armsCm?.[0]) {
        setError("armsCm", { type: "manual", message: fieldErrors.armsCm[0] });
      }
      if (fieldErrors.thighsCm?.[0]) {
        setError("thighsCm", {
          type: "manual",
          message: fieldErrors.thighsCm[0],
        });
      }
      if (fieldErrors.shouldersCm?.[0]) {
        setError("shouldersCm", {
          type: "manual",
          message: fieldErrors.shouldersCm[0],
        });
      }
      if (fieldErrors.loggedAt?.[0]) {
        setError("loggedAt", {
          type: "manual",
          message: fieldErrors.loggedAt[0],
        });
      }
      if (fieldErrors.notes?.[0]) {
        setError("notes", { type: "manual", message: fieldErrors.notes[0] });
      }
      return;
    }

    mutation.mutate(validated.data);
    reset();
  };

  const latestMeasurement = bodyMeasurements?.[0];
  const shortDate = (value: string) =>
    new Date(value).toLocaleDateString(undefined, {
      month: "short",
      day: "numeric",
      year: "numeric",
    });
  const measurementFields = [
    { key: "chestCm", label: "Chest" },
    { key: "waistCm", label: "Waist" },
    { key: "armsCm", label: "Arms" },
    { key: "thighsCm", label: "Thighs" },
    { key: "shouldersCm", label: "Shoulders" },
  ] as const;

  return (
    <div className="space-y-6 p-4">
      <div className="rounded-2xl border border-white/10 bg-white/5 p-4">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <p className="text-xs font-semibold tracking-widest text-[#EEFF00] uppercase">
              LATEST MEASUREMENTS
            </p>
            <p className="font-heading mt-2 text-2xl font-bold text-white">
              {latestMeasurement ? "Body snapshot logged" : "No entries yet"}
            </p>
          </div>
          <div className="rounded-lg border border-white/10 bg-[#131921]/60 px-3 py-2 text-sm text-[#94a3b8]">
            {latestMeasurement
              ? shortDate(latestMeasurement.loggedAt)
              : "Add your first log"}
          </div>
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-[0.95fr_1.05fr]">
        <form
          id="body-measurement-log-form"
          onSubmit={handleSubmit(onSubmit)}
          className="space-y-4 rounded-2xl border border-white/10 bg-[#131921]/60 p-5 backdrop-blur-md"
        >
          <div className="space-y-1">
            <h2 className="font-heading text-xl font-bold tracking-tight text-white">
              Log measurements
            </h2>
            <p className="text-sm text-[#94a3b8]">
              Capture whichever body stats you want to track this week.
            </p>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label
                htmlFor="chestCm"
                className="block text-sm font-medium text-white"
              >
                Chest (cm)
              </label>
              <input
                id="chestCm"
                type="number"
                step="0.1"
                {...register("chestCm")}
                className={`mt-1 ${inputClasses}`}
              />
              {errors.chestCm && (
                <p className="mt-1 text-xs text-red-400">
                  {errors.chestCm.message}
                </p>
              )}
            </div>

            <div>
              <label
                htmlFor="waistCm"
                className="block text-sm font-medium text-white"
              >
                Waist (cm)
              </label>
              <input
                id="waistCm"
                type="number"
                step="0.1"
                {...register("waistCm")}
                className={`mt-1 ${inputClasses}`}
              />
              {errors.waistCm && (
                <p className="mt-1 text-xs text-red-400">
                  {errors.waistCm.message}
                </p>
              )}
            </div>

            <div>
              <label
                htmlFor="armsCm"
                className="block text-sm font-medium text-white"
              >
                Arms (cm)
              </label>
              <input
                id="armsCm"
                type="number"
                step="0.1"
                {...register("armsCm")}
                className={`mt-1 ${inputClasses}`}
              />
              {errors.armsCm && (
                <p className="mt-1 text-xs text-red-400">
                  {errors.armsCm.message}
                </p>
              )}
            </div>

            <div>
              <label
                htmlFor="thighsCm"
                className="block text-sm font-medium text-white"
              >
                Thighs (cm)
              </label>
              <input
                id="thighsCm"
                type="number"
                step="0.1"
                {...register("thighsCm")}
                className={`mt-1 ${inputClasses}`}
              />
              {errors.thighsCm && (
                <p className="mt-1 text-xs text-red-400">
                  {errors.thighsCm.message}
                </p>
              )}
            </div>

            <div>
              <label
                htmlFor="shouldersCm"
                className="block text-sm font-medium text-white"
              >
                Shoulders (cm)
              </label>
              <input
                id="shouldersCm"
                type="number"
                step="0.1"
                {...register("shouldersCm")}
                className={`mt-1 ${inputClasses}`}
              />
              {errors.shouldersCm && (
                <p className="mt-1 text-xs text-red-400">
                  {errors.shouldersCm.message}
                </p>
              )}
            </div>

            <div>
              <label
                htmlFor="measure-loggedAt"
                className="block text-sm font-medium text-white"
              >
                Date
              </label>
              <Controller
                control={control}
                name="loggedAt"
                render={({ field }) => (
                  <DatePicker
                    id="measure-loggedAt"
                    value={field.value}
                    onChange={field.onChange}
                    className="mt-1"
                  />
                )}
              />
              {errors.loggedAt && (
                <p className="mt-1 text-xs text-red-400">
                  {errors.loggedAt.message}
                </p>
              )}
            </div>
          </div>

          <div>
            <label
              htmlFor="measure-notes"
              className="block text-sm font-medium text-white"
            >
              Notes
            </label>
            <textarea
              id="measure-notes"
              {...register("notes")}
              rows={3}
              className={`mt-1 ${inputClasses}`}
            />
          </div>

          <button
            type="submit"
            disabled={mutation.isPending}
            aria-busy={mutation.isPending}
            aria-label="Save measurements"
            className="glass-button-lime inline-flex w-full cursor-pointer items-center justify-center gap-2 px-5 py-3 text-sm disabled:cursor-not-allowed disabled:opacity-50 sm:w-auto"
          >
            {mutation.isPending ? <LoadingDots /> : "Save measurements"}
          </button>
        </form>

        <div className="space-y-4">
          {bodyMeasurements && bodyMeasurements.length > 0 ? (
            <>
              <div className="rounded-2xl border border-white/10 bg-[#131921]/60 p-4 backdrop-blur-md">
                <div className="mb-3">
                  <h3 className="font-heading text-lg font-bold tracking-tight text-white">
                    Measurement chart
                  </h3>
                  <p className="mt-1 text-sm text-[#94a3b8]">
                    See how your body composition has changed over time.
                  </p>
                </div>
                <BodyMeasurementChart data={bodyMeasurements} />
              </div>
              <div className="rounded-2xl border border-white/10 bg-[#131921]/60 p-4 backdrop-blur-md">
                <div className="mb-3 flex items-start justify-between gap-3">
                  <div>
                    <h3 className="font-heading text-lg font-bold tracking-tight text-white">
                      Latest snapshot
                    </h3>
                    <p className="mt-1 text-sm text-[#94a3b8]">
                      Most recent measurements saved.
                    </p>
                  </div>
                  {latestMeasurement && (
                    <button
                      type="button"
                      onClick={() => setConfirmDelete(true)}
                      disabled={deleteMutation.isPending}
                      className="shrink-0 cursor-pointer rounded-lg px-2 py-1 text-xs font-medium text-red-400 transition hover:bg-red-500/10 hover:text-red-300 disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      Delete entry
                    </button>
                  )}
                </div>
                <div className="grid gap-2 sm:grid-cols-2">
                  {measurementFields.map((field) => {
                    const value = latestMeasurement?.[field.key];
                    return (
                      <div
                        key={field.key}
                        className="rounded-lg border border-white/10 bg-white/5 px-3 py-2 text-sm"
                      >
                        <span className="text-[#94a3b8]">{field.label}</span>
                        <p className="mt-1 font-medium">
                          {value !== null && value !== undefined && value !== ""
                            ? `${Number(value)} cm`
                            : "—"}
                        </p>
                      </div>
                    );
                  })}
                </div>
              </div>
            </>
          ) : isLoading ? (
            <SkeletonCard className="w-full" />
          ) : (
            <EmptyState
              title="No measurements yet"
              message="Start tracking your body measurements to see changes over time."
              action={{
                label: "Log your first entry",
                onClick: () => {
                  document
                    .getElementById("body-measurement-log-form")
                    ?.scrollIntoView({ behavior: "smooth" });
                },
              }}
            />
          )}
        </div>
      </div>
      <ConfirmDialog
        open={confirmDelete}
        onOpenChange={setConfirmDelete}
        title="Delete the latest measurements?"
        description="This entry will be removed from your history and charts. The previous entry becomes the latest."
        confirmLabel="Delete"
        onConfirm={() => {
          if (latestMeasurement) deleteMutation.mutate(latestMeasurement.id);
          setConfirmDelete(false);
        }}
      />
    </div>
  );
};

export default BodyMeasurementLog;
