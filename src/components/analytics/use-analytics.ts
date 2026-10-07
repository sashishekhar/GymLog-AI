"use client";

import { useQuery } from "@tanstack/react-query";

import { api } from "@/lib/api";
import { queryKeys } from "@/lib/query-keys";
import type {
  BodyCompositionPayload,
  ConsistencyPayload,
  MuscleGroupsPayload,
  NutritionPayload,
  PrsPayload,
  TimeRangeValue,
  VolumePayload,
} from "@/lib/analytics-types";

const STALE_MS = 5 * 60 * 1000;

function useEndpoint<T>(
  key: readonly string[],
  path: string,
  range: TimeRangeValue,
  tz: number,
) {
  return useQuery<T>({
    queryKey: [...key, range, tz],
    queryFn: () => api.get<T>(`/api/analytics/${path}?range=${range}&tz=${tz}`),
    staleTime: STALE_MS,
    // Keep the previous range's data on screen while the next one loads, so
    // switching ranges doesn't flash every section back to a skeleton.
    placeholderData: (previous) => previous,
  });
}

/**
 * One query per analytics endpoint. They are deliberately independent: each
 * section renders its own loading / error / empty state, so a single failing
 * endpoint degrades one card instead of blanking the page.
 *
 * Keys extend `queryKeys.analytics.*`, so mutations elsewhere (finish a
 * workout, log a meal or weigh-in) invalidate them via `analytics.all`.
 *
 * `tz` is the browser's UTC offset; the routes bucket days and weeks on the
 * user's calendar rather than the server's (usually UTC) clock.
 */
export function useAnalytics(range: TimeRangeValue) {
  const tz = new Date().getTimezoneOffset();

  return {
    prs: useEndpoint<PrsPayload>(queryKeys.analytics.prs, "prs", range, tz),
    volume: useEndpoint<VolumePayload>(
      queryKeys.analytics.volume,
      "volume",
      range,
      tz,
    ),
    consistency: useEndpoint<ConsistencyPayload>(
      queryKeys.analytics.consistency,
      "consistency",
      range,
      tz,
    ),
    muscleGroups: useEndpoint<MuscleGroupsPayload>(
      queryKeys.analytics.muscleGroups,
      "muscle-groups",
      range,
      tz,
    ),
    body: useEndpoint<BodyCompositionPayload>(
      queryKeys.analytics.bodyComposition,
      "body-composition",
      range,
      tz,
    ),
    nutrition: useEndpoint<NutritionPayload>(
      queryKeys.analytics.nutrition,
      "nutrition",
      range,
      tz,
    ),
  };
}
