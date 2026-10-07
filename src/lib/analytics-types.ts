// Shared contract between the /api/analytics/* routes and the analytics UI.
// Each route ends with `satisfies XPayload`, so a server-side shape change
// that the charts don't know about fails the type-check instead of the page.

import type { TimeRange } from "./analytics-time";

export type TimeRangeValue = TimeRange;

/** Granularity of a time series. Picked by the server from the range. */
export type Bucket = "day" | "week" | "month";

// ── Volume ────────────────────────────────────────────────────────────────

export interface VolumePoint {
  /** Day `YYYY-MM-DD`, week (its Monday) `YYYY-MM-DD`, or month `YYYY-MM`. */
  key: string;
  volume: number;
  sessions: number;
}

export interface VolumePayload {
  bucket: Bucket;
  /** Every bucket in the range, zero-filled, oldest first. */
  series: VolumePoint[];
  /** Key of the bucket containing "now" — still in progress, so trend math
   *  must not treat its (partial) total as a real drop. */
  currentKey: string;
  totalVolume: number;
  totalSets: number;
  completedSessions: number;
}

// ── Muscle balance ────────────────────────────────────────────────────────

export interface MuscleGroupStat {
  name: string;
  /** Working sets credited to this group: 1 per set as the primary muscle,
   *  0.5 per set as a secondary muscle. */
  sets: number;
  percentage: number;
  setsPerWeek: number;
}

export interface MuscleGroupsPayload {
  muscleGroups: MuscleGroupStat[];
  totalSets: number;
  weeks: number;
}

// ── Strength / PRs ────────────────────────────────────────────────────────

export interface PrEvent {
  date: string;
  exerciseId: string;
  exercise: string;
  weightKg: number;
  reps: number;
  estimated1RM: number;
  /** Best estimated 1RM before this session — what the PR beat. */
  previousBest: number;
}

export interface ExerciseSessionBest {
  date: string;
  estimated1RM: number;
  weightKg: number;
  reps: number;
}

export interface ExerciseProgress {
  exerciseId: string;
  exercise: string;
  /** Best set (by estimated 1RM) of each session in the range, oldest first. */
  sessions: ExerciseSessionBest[];
}

export interface PrsPayload {
  /** Sessions in the range where an exercise beat its all-time best. */
  totalPRs: number;
  exercisesWithPRs: number;
  /** Most recent PRs first. */
  recentPRs: PrEvent[];
  /** Weighted exercises trained in the range, most-trained first. */
  exercises: ExerciseProgress[];
}

// ── Consistency ───────────────────────────────────────────────────────────

export interface WeekActivity {
  /** Monday of the week, `YYYY-MM-DD`. */
  week: string;
  sessions: number;
  isCurrent: boolean;
}

export interface ConsistencyPayload {
  completedSessions: number;
  sessionsPerWeek: number;
  /** Consecutive weeks with ≥1 workout. The current week only breaks the
   *  streak once it is over. */
  currentStreak: number;
  longestStreak: number;
  /** Training days per week in the active routine, or `null` without one. */
  plannedPerWeek: number | null;
  /** Share of planned sessions completed over the FULL weeks in range (extra
   *  sessions in one week don't cover a missed one). `null` without a routine
   *  or before the first full week. */
  adherenceRate: number | null;
  weeklyActivity: WeekActivity[];
}

// ── Body composition ──────────────────────────────────────────────────────

export interface WeightPoint {
  loggedAt: string;
  /** User-local day — the chart's x-axis. */
  day: string;
  weightKg: number;
}

export interface MeasurementPoint {
  loggedAt: string;
  chestCm: number | null;
  waistCm: number | null;
  armsCm: number | null;
  thighsCm: number | null;
  shouldersCm: number | null;
}

export interface BodyCompositionPayload {
  weight: WeightPoint[];
  measurements: MeasurementPoint[];
}

export type MeasurementField = Exclude<keyof MeasurementPoint, "loggedAt">;

// ── Nutrition ─────────────────────────────────────────────────────────────

export interface Macros {
  calories: number;
  protein: number;
  carbs: number;
  fat: number;
}

export interface NutritionPoint {
  key: string;
  /** Days with at least one meal logged in this bucket. */
  loggedDays: number;
  /** Per-day values (for weekly buckets: the average of the LOGGED days).
   *  `null` when nothing was logged, so charts show a gap instead of a fake
   *  zero-calorie day. */
  calories: number | null;
  protein: number | null;
  carbs: number | null;
  fat: number | null;
}

export interface NutritionPayload {
  bucket: Bucket;
  series: NutritionPoint[];
  /** Average per LOGGED day — unlogged days are unknown, not zero. */
  averages: Macros;
  loggedDays: number;
  rangeDays: number;
}

// ── Insights ──────────────────────────────────────────────────────────────

export type InsightTone = "positive" | "warning" | "negative" | "neutral";

export interface Insight {
  text: string;
  tone: InsightTone;
}
