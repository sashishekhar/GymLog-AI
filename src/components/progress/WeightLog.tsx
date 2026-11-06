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
import { Trash2 } from "lucide-react";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { api } from "@/lib/api";
import dynamic from "next/dynamic";

// Recharts is heavy and only used for the chart; lazy-load it so it stays out
// of the page's initial JS bundle. The form + list render immediately.
const WeightChart = dynamic(() => import("./WeightChart"), {
  ssr: false,
  loading: () => <SkeletonCard className="h-64 w-full" />,
});

interface WeightLogEntry {
  id: string;
  userId: string;
  notes: string | null;
  weightKg: number | string | null;
  loggedAt: string;
  createdAt: string;
  updatedAt: string;
}

const weightLogSchema = z.object({
  weightKg: z.preprocess(
    (val) => parseFloat(String(val)),
    z.number().positive("Weight must be a positive number"),
  ),
  loggedAt: z.string().min(1, "Date is required"),
  notes: z.string().optional(),
});

type WeightLogFormValues = z.infer<typeof weightLogSchema>;

const WeightLog = () => {
  const queryClient = useQueryClient();

  // Shared with the dashboard's "latest weight" stat (queryKeys.weight), so
  // logging here invalidates the dashboard's cache too.
  const { data: weightLogs, isLoading } = useQuery<WeightLogEntry[]>({
    queryKey: queryKeys.weight,
    queryFn: async () => {
      const response = await fetch("/api/weight");
      if (!response.ok) {
        throw new Error("Failed to fetch weight logs");
      }
      return response.json();
    },
  });

  // Mistyped entries used to be permanent; now they can be removed.
  const [toDelete, setToDelete] = React.useState<WeightLogEntry | null>(null);
  const deleteMutation = useMutation({
    mutationFn: (id: string) => api.del(`/api/weight?id=${id}`),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.weight });
      queryClient.invalidateQueries({ queryKey: queryKeys.analytics.all });
      queryClient.invalidateQueries({ queryKey: queryKeys.nutritionTargets });
    },
  });

  const mutation = useMutation({
    mutationFn: async (newWeightLog: WeightLogFormValues) => {
      const response = await fetch("/api/weight", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify(newWeightLog),
      });

      if (!response.ok) {
        throw new Error("Failed to add weight log");
      }

      return response.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.weight });
      // Latest weight feeds the analytics overview and the calorie targets.
      queryClient.invalidateQueries({ queryKey: queryKeys.analytics.all });
      queryClient.invalidateQueries({ queryKey: queryKeys.nutritionTargets });
    },
  });

  const {
    register,
    handleSubmit,
    reset,
    control,
    formState: { errors },
  } = useForm<WeightLogFormValues>({
    defaultValues: {
      loggedAt: toDefaultValue(),
    },
  });

  const inputClasses =
    "w-full rounded-xl border border-white/10 bg-[#131921]/60 px-4 py-3 text-sm text-white backdrop-blur-md transition outline-none placeholder:text-[#475569] focus:border-[#eeff00]";

  const onSubmit = (data: WeightLogFormValues) => {
    const validated = weightLogSchema.safeParse(data);

    if (!validated.success) {
      return;
    }

    mutation.mutate(validated.data);
    reset();
  };

  const latestWeight = weightLogs?.[0];
  const shortDate = (value: string) =>
    new Date(value).toLocaleDateString(undefined, {
      month: "short",
      day: "numeric",
      year: "numeric",
    });

  return (
    <div className="space-y-6 p-4">
      <div className="rounded-2xl border border-white/10 bg-white/5 p-4">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <p className="text-xs font-semibold tracking-widest text-[#EEFF00] uppercase">
              LATEST WEIGHT
            </p>
            <p className="font-heading mt-2 text-2xl font-bold text-white">
              {latestWeight
                ? `${Number(latestWeight.weightKg).toFixed(1)} kg`
                : "No entries yet"}
            </p>
          </div>
          <div className="rounded-lg border border-white/10 bg-[#131921]/60 px-3 py-2 text-sm text-[#94a3b8]">
            {latestWeight
              ? shortDate(latestWeight.loggedAt)
              : "Add your first log"}
          </div>
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-[0.9fr_1.1fr]">
        <form
          id="weight-log-form"
          onSubmit={handleSubmit(onSubmit)}
          className="space-y-4 rounded-2xl border border-white/10 bg-[#131921]/60 p-5 backdrop-blur-md"
        >
          <div className="space-y-1">
            <h2 className="font-heading text-xl font-bold tracking-tight text-white">
              Log weight
            </h2>
            <p className="text-sm text-[#94a3b8]">
              Capture today’s reading and jot a note if needed.
            </p>
          </div>

          <div>
            <label
              htmlFor="weightKg"
              className="block text-sm font-medium text-white"
            >
              Weight (kg)
            </label>
            <input
              id="weightKg"
              type="number"
              step="0.1"
              {...register("weightKg")}
              className={`mt-1 ${inputClasses}`}
            />
            {errors.weightKg && (
              <p className="mt-1 text-xs text-red-400">
                {errors.weightKg.message}
              </p>
            )}
          </div>

          <div>
            <label
              htmlFor="weight-loggedAt"
              className="block text-sm font-medium text-white"
            >
              Date
            </label>
            <Controller
              control={control}
              name="loggedAt"
              render={({ field }) => (
                <DatePicker
                  id="weight-loggedAt"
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

          <div>
            <label
              htmlFor="weight-notes"
              className="block text-sm font-medium text-white"
            >
              Notes
            </label>
            <textarea
              id="weight-notes"
              {...register("notes")}
              rows={3}
              className={`mt-1 ${inputClasses}`}
            />
          </div>

          <button
            type="submit"
            disabled={mutation.isPending}
            aria-busy={mutation.isPending}
            aria-label="Save weight"
            className="glass-button-lime inline-flex w-full cursor-pointer items-center justify-center gap-2 px-5 py-3 text-sm disabled:cursor-not-allowed disabled:opacity-50 sm:w-auto"
          >
            {mutation.isPending ? <LoadingDots /> : "Save weight"}
          </button>
        </form>

        <div className="space-y-4">
          {weightLogs && weightLogs.length > 0 ? (
            <>
              <div className="rounded-2xl border border-white/10 bg-[#131921]/60 p-4 backdrop-blur-md">
                <div className="mb-3">
                  <h3 className="font-heading text-lg font-bold tracking-tight text-white">
                    Weight trend
                  </h3>
                  <p className="mt-1 text-sm text-[#94a3b8]">
                    A quick view of your recent history.
                  </p>
                </div>
                <WeightChart data={weightLogs} />
              </div>
              <div className="rounded-2xl border border-white/10 bg-[#131921]/60 p-4 backdrop-blur-md">
                <div className="mb-3 flex items-center justify-between">
                  <div>
                    <h3 className="font-heading text-lg font-bold tracking-tight text-white">
                      Recent entries
                    </h3>
                    <p className="mt-1 text-sm text-[#94a3b8]">
                      Latest measurements in reverse order.
                    </p>
                  </div>
                </div>
                <div className="space-y-2">
                  {weightLogs.map((log: WeightLogEntry) => (
                    <div
                      key={log.id}
                      className="flex items-center justify-between gap-3 rounded-lg border border-white/10 bg-white/5 px-3 py-2 text-sm"
                    >
                      <span>{shortDate(log.loggedAt)}</span>
                      <span className="flex items-center gap-2">
                        <span className="font-medium">
                          {Number(log.weightKg).toFixed(1)} kg
                        </span>
                        <button
                          type="button"
                          onClick={() => setToDelete(log)}
                          disabled={deleteMutation.isPending}
                          aria-label={`Delete weight entry from ${shortDate(log.loggedAt)}`}
                          className="-my-1 -mr-1.5 cursor-pointer rounded-lg p-1.5 text-[#94a3b8] transition hover:bg-red-500/10 hover:text-red-400 disabled:cursor-not-allowed disabled:opacity-50"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            </>
          ) : isLoading ? (
            <SkeletonCard className="w-full" />
          ) : (
            <EmptyState
              title="No weight entries yet"
              message="Start tracking your body weight to see it trend over time."
              action={{
                label: "Log your first entry",
                onClick: () => {
                  document
                    .getElementById("weight-log-form")
                    ?.scrollIntoView({ behavior: "smooth" });
                },
              }}
            />
          )}
        </div>
      </div>
      <ConfirmDialog
        open={toDelete !== null}
        onOpenChange={(open) => !open && setToDelete(null)}
        title="Delete this weigh-in?"
        description={
          toDelete
            ? `${Number(toDelete.weightKg).toFixed(1)} kg on ${shortDate(toDelete.loggedAt)} will be removed from your history and charts.`
            : undefined
        }
        confirmLabel="Delete"
        onConfirm={() => {
          if (toDelete) deleteMutation.mutate(toDelete.id);
          setToDelete(null);
        }}
      />
    </div>
  );
};

export default WeightLog;
