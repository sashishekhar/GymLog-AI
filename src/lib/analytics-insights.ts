// Deterministic insight engine: turns analytics payloads into plain-language
// "so what" sentences. Pure — no I/O, no React, no Date.now() — so every rule
// here is unit-tested in tests/unit/analytics-insights.test.ts.

import type {
  BodyCompositionPayload,
  ConsistencyPayload,
  ExerciseSessionBest,
  Insight,
  MeasurementField,
  MuscleGroupsPayload,
  NutritionPayload,
  PrsPayload,
  VolumePayload,
} from "./analytics-types";
import { fmt, grouped, plural, signed } from "./analytics-format";

const DAY_MS = 86_400_000;

function mean(values: number[]): number {
  return values.length ? values.reduce((a, b) => a + b, 0) / values.length : 0;
}

function pctChange(from: number, to: number): number {
  return from === 0 ? 0 : ((to - from) / from) * 100;
}

/** "A, B and 2 more" — keeps an insight to one readable line. */
function listNames(names: string[], max = 3): string {
  if (names.length <= max) {
    return names.length > 1
      ? `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}`
      : names.join("");
  }
  return `${names.slice(0, max).join(", ")} and ${names.length - max} more`;
}

// ── Strength ──────────────────────────────────────────────────────────────

export type TrendStatus =
  "trending_up" | "plateaued" | "regressing" | "insufficient_data";

export interface ExerciseTrend {
  status: TrendStatus;
  /** Change in estimated 1RM between the first and second half of the range. */
  deltaKg: number;
  deltaPct: number;
}

/** Below this change between halves, a lift counts as flat. */
const TREND_THRESHOLD_PCT = 2.5;

/**
 * Trend of one lift from its per-session best sets. Compares the average
 * estimated 1RM of the first half of the time span with the second half —
 * averaging halves (not first vs last session) keeps one off day from
 * flipping the verdict. Needs 3+ sessions over 2+ weeks; a plateau needs
 * 3+ weeks of flat numbers before it is called one.
 */
export function getExerciseTrend(
  sessions: ExerciseSessionBest[],
): ExerciseTrend {
  const none: ExerciseTrend = {
    status: "insufficient_data",
    deltaKg: 0,
    deltaPct: 0,
  };
  if (sessions.length < 3) return none;

  const times = sessions.map((s) => new Date(s.date).getTime());
  const first = Math.min(...times);
  const last = Math.max(...times);
  const spanDays = (last - first) / DAY_MS;
  if (spanDays < 14) return none;

  const mid = first + (last - first) / 2;
  const early = sessions
    .filter((_, i) => times[i] <= mid)
    .map((s) => s.estimated1RM);
  const late = sessions
    .filter((_, i) => times[i] > mid)
    .map((s) => s.estimated1RM);
  if (early.length === 0 || late.length === 0) return none;

  const deltaKg = mean(late) - mean(early);
  const deltaPct = pctChange(mean(early), mean(late));

  if (deltaPct >= TREND_THRESHOLD_PCT)
    return { status: "trending_up", deltaKg, deltaPct };
  if (deltaPct <= -TREND_THRESHOLD_PCT)
    return { status: "regressing", deltaKg, deltaPct };
  if (spanDays >= 21) return { status: "plateaued", deltaKg, deltaPct };
  return { ...none, deltaKg, deltaPct };
}

export function getStrengthInsights(prs: PrsPayload): Insight[] {
  if (prs.exercises.length === 0) {
    return [
      {
        text: "No weighted sets in this period. Log weight and reps on your sets to track strength.",
        tone: "neutral",
      },
    ];
  }

  const insights: Insight[] = [];

  if (prs.totalPRs > 0) {
    insights.push({
      text: `${plural(prs.totalPRs, "personal record")} across ${plural(prs.exercisesWithPRs, "exercise")} in this period.`,
      tone: "positive",
    });
  }

  const up: string[] = [];
  const flat: string[] = [];
  const down: string[] = [];
  for (const ex of prs.exercises) {
    const trend = getExerciseTrend(ex.sessions);
    if (trend.status === "trending_up")
      up.push(`${ex.exercise} (${signed(trend.deltaKg)} kg)`);
    if (trend.status === "plateaued") flat.push(ex.exercise);
    if (trend.status === "regressing")
      down.push(`${ex.exercise} (${signed(trend.deltaKg)} kg)`);
  }

  if (up.length > 0) {
    insights.push({
      text: `Getting stronger on ${listNames(up)}.`,
      tone: "positive",
    });
  }
  if (flat.length > 0) {
    insights.push({
      text: `${listNames(flat)} ${flat.length === 1 ? "has" : "have"} been flat for 3+ weeks. Try a new rep range or add a set.`,
      tone: "warning",
    });
  }
  if (down.length > 0) {
    insights.push({
      text: `${listNames(down)} ${down.length === 1 ? "is" : "are"} trending down. Check sleep, food and recovery, or take a deload week.`,
      tone: "negative",
    });
  }

  if (insights.length === 0) {
    insights.push({
      text: "Keep logging. A lift needs 3+ sessions over 2+ weeks before a trend shows.",
      tone: "neutral",
    });
  }
  return insights;
}

// ── Volume ────────────────────────────────────────────────────────────────

/** Volume must move at least this much between halves to count as a trend. */
const VOLUME_TREND_PCT = 10;

export function getVolumeInsight(volume: VolumePayload): Insight {
  if (volume.completedSessions === 0) {
    return { text: "No completed workouts in this period.", tone: "neutral" };
  }

  const summary = `${grouped(volume.totalVolume)} kg lifted over ${plural(volume.completedSessions, "workout")}`;

  // The in-progress bucket is excluded: Monday's half-empty week is not a drop.
  const complete = volume.series.filter((p) => p.key !== volume.currentKey);
  if (volume.bucket === "day" || complete.length < 4) {
    return {
      text: `${summary}. Pick a longer range to see the trend.`,
      tone: "neutral",
    };
  }

  const half = Math.floor(complete.length / 2);
  const early = mean(complete.slice(0, half).map((p) => p.volume));
  const late = mean(
    complete.slice(complete.length - half).map((p) => p.volume),
  );
  const unit = volume.bucket === "week" ? "week" : "month";

  if (early === 0 && late > 0) {
    return {
      text: `${summary}. Your volume picked up this period.`,
      tone: "positive",
    };
  }

  const change = pctChange(early, late);
  if (change >= VOLUME_TREND_PCT) {
    return {
      text: `${summary}. Your average per ${unit} is up ${fmt(change)}% (${grouped(early)} → ${grouped(late)} kg).`,
      tone: "positive",
    };
  }
  if (change <= -VOLUME_TREND_PCT) {
    return {
      text: `${summary}. Your average per ${unit} is down ${fmt(Math.abs(change))}% (${grouped(early)} → ${grouped(late)} kg). That's fine if it was a planned deload.`,
      tone: "warning",
    };
  }
  return {
    text: `${summary}. Your volume per ${unit} is steady.`,
    tone: "neutral",
  };
}

// ── Muscle balance ────────────────────────────────────────────────────────

type Pattern = "push" | "pull" | "legs" | "core";

/** Lower-cased muscle name → movement pattern, for the push:pull ratio. */
const MOVEMENT_PATTERNS: Record<string, Pattern> = {
  chest: "push",
  shoulders: "push",
  "front delts": "push",
  triceps: "push",
  back: "pull",
  lats: "pull",
  "upper back": "pull",
  traps: "pull",
  "rear delts": "pull",
  biceps: "pull",
  forearms: "pull",
  quads: "legs",
  hamstrings: "legs",
  glutes: "legs",
  calves: "legs",
  adductors: "legs",
  "hip flexors": "legs",
  core: "core",
  abs: "core",
  obliques: "core",
};

/** Groups every balanced program trains directly. */
const MAJOR_GROUPS = ["Chest", "Back", "Shoulders", "Quads", "Hamstrings"];
/** Below this many sets a week, a major group is getting maintenance at best. */
const LOW_SETS_PER_WEEK = 4;

export function getMuscleBalanceInsights(mg: MuscleGroupsPayload): Insight[] {
  if (mg.muscleGroups.length === 0 || mg.totalSets === 0) {
    return [
      { text: "No working sets logged in this period.", tone: "neutral" },
    ];
  }

  const insights: Insight[] = [];
  const byName = new Map(mg.muscleGroups.map((g) => [g.name.toLowerCase(), g]));

  let push = 0;
  let pull = 0;
  for (const g of mg.muscleGroups) {
    const pattern = MOVEMENT_PATTERNS[g.name.toLowerCase()];
    if (pattern === "push") push += g.sets;
    if (pattern === "pull") pull += g.sets;
  }
  if (push > 0 && pull > 0) {
    const ratio = push / pull;
    if (ratio > 1.5) {
      insights.push({
        text: `You did ${fmt(ratio)}× more pushing than pulling (${fmt(push)} vs ${fmt(pull)} sets). Add rows or pull-ups to protect your shoulders.`,
        tone: "warning",
      });
    } else if (ratio < 1 / 1.5) {
      insights.push({
        text: `You did ${fmt(1 / ratio)}× more pulling than pushing (${fmt(pull)} vs ${fmt(push)} sets). Add some pressing to balance it.`,
        tone: "warning",
      });
    } else {
      insights.push({
        text: `Push and pull are balanced (${fmt(push)} vs ${fmt(pull)} sets).`,
        tone: "positive",
      });
    }
  } else if (push > 0 || pull > 0) {
    insights.push({
      text: `Only ${push > 0 ? "pushing" : "pulling"} work logged. Train the opposite movement too.`,
      tone: "warning",
    });
  }

  const missing = MAJOR_GROUPS.filter(
    (name) => !byName.has(name.toLowerCase()),
  );
  const low = MAJOR_GROUPS.filter((name) => {
    const g = byName.get(name.toLowerCase());
    return g !== undefined && g.setsPerWeek < LOW_SETS_PER_WEEK;
  });
  if (missing.length > 0) {
    insights.push({
      text: `No direct work for ${listNames(missing)} in this period.`,
      tone: "warning",
    });
  }
  if (low.length > 0) {
    insights.push({
      text: `${listNames(low)} ${low.length === 1 ? "gets" : "get"} fewer than ${LOW_SETS_PER_WEEK} sets a week. Most lifters need around 10 sets a week to keep growing.`,
      tone: "warning",
    });
  }
  if (missing.length === 0 && low.length === 0) {
    insights.push({
      text: "Every major muscle group got regular work.",
      tone: "positive",
    });
  }
  return insights;
}

// ── Consistency ───────────────────────────────────────────────────────────

const DEFAULT_TARGET_PER_WEEK = 3;

export function getConsistencyInsights(c: ConsistencyPayload): Insight[] {
  if (c.completedSessions === 0) {
    return [
      {
        text: "No workouts in this period yet. Finish a workout to start a streak.",
        tone: "neutral",
      },
    ];
  }

  const insights: Insight[] = [];

  if (c.currentStreak >= 2) {
    insights.push({
      text:
        `You've trained ${c.currentStreak} weeks in a row.` +
        (c.longestStreak > c.currentStreak
          ? ` Your best in this range is ${c.longestStreak}.`
          : " That's your best in this range."),
      tone: "positive",
    });
  } else if (c.currentStreak === 0 && c.longestStreak > 0) {
    insights.push({
      text: `Your streak ended. Your best in this range was ${plural(c.longestStreak, "week")}. One workout this week starts a new one.`,
      tone: "warning",
    });
  }

  if (c.plannedPerWeek !== null && c.adherenceRate !== null) {
    const tone =
      c.adherenceRate >= 85
        ? "positive"
        : c.adherenceRate >= 60
          ? "neutral"
          : "warning";
    const verdict =
      c.adherenceRate >= 85
        ? "Excellent."
        : c.adherenceRate >= 60
          ? "Solid. Aim to hit every planned day."
          : "If the plan feels like too much, try a lighter routine you can keep up.";
    insights.push({
      text: `You completed ${c.adherenceRate}% of your planned workouts (${c.plannedPerWeek} a week). ${verdict}`,
      tone,
    });
  } else if (c.plannedPerWeek === null) {
    insights.push({
      text: `You average ${fmt(c.sessionsPerWeek)} workouts a week. Set up a weekly routine to track how well you stick to a plan.`,
      tone:
        c.sessionsPerWeek >= DEFAULT_TARGET_PER_WEEK ? "positive" : "neutral",
    });
  }

  return insights;
}

// ── Body composition ──────────────────────────────────────────────────────

const MEASUREMENT_LABELS: Record<MeasurementField, string> = {
  chestCm: "Chest",
  waistCm: "Waist",
  armsCm: "Arms",
  thighsCm: "Thighs",
  shouldersCm: "Shoulders",
};

export interface MeasurementChange {
  field: MeasurementField;
  label: string;
  first: number;
  latest: number;
  delta: number;
}

/** First vs latest LOGGED value per measurement. Rows often leave fields
 *  blank, so comparing row[0] with row[n] would miss most changes. */
export function getMeasurementChanges(
  body: BodyCompositionPayload,
): MeasurementChange[] {
  const changes: MeasurementChange[] = [];
  for (const field of Object.keys(MEASUREMENT_LABELS) as MeasurementField[]) {
    const values = body.measurements
      .map((m) => m[field])
      .filter((v): v is number => v !== null);
    if (values.length === 0) continue;
    const first = values[0];
    const latest = values[values.length - 1];
    changes.push({
      field,
      label: MEASUREMENT_LABELS[field],
      first,
      latest,
      delta: latest - first,
    });
  }
  return changes;
}

/** Faster than this (kg/week, either direction) usually costs muscle or is water. */
const FAST_RATE_KG_PER_WEEK = 1;

export function getBodyInsights(body: BodyCompositionPayload): Insight[] {
  const insights: Insight[] = [];
  const { weight } = body;

  if (weight.length >= 2) {
    const first = weight[0];
    const last = weight[weight.length - 1];
    const delta = last.weightKg - first.weightKg;
    const weeks = Math.max(
      1 / 7,
      (new Date(last.loggedAt).getTime() - new Date(first.loggedAt).getTime()) /
        (7 * DAY_MS),
    );
    const rate = delta / weeks;
    const direction =
      Math.abs(delta) < 0.5 ? "steady" : delta > 0 ? "up" : "down";
    const text =
      direction === "steady"
        ? `Your weight held steady at about ${fmt(last.weightKg)} kg.`
        : `Your weight went ${direction} ${fmt(Math.abs(delta))} kg (${fmt(first.weightKg)} → ${fmt(last.weightKg)} kg), about ${signed(rate)} kg a week.`;
    insights.push({ text, tone: "neutral" });
    if (Math.abs(rate) > FAST_RATE_KG_PER_WEEK && weeks >= 2) {
      insights.push({
        text: `That's faster than ${FAST_RATE_KG_PER_WEEK} kg a week. Changes this quick are often water, or muscle you'd rather keep.`,
        tone: "warning",
      });
    }
  } else if (weight.length === 1) {
    insights.push({
      text: `One weigh-in (${fmt(weight[0].weightKg)} kg). Log your weight weekly to see a trend.`,
      tone: "neutral",
    });
  }

  const changed = getMeasurementChanges(body).filter(
    (c) => Math.abs(c.delta) >= 0.5,
  );
  if (changed.length > 0) {
    insights.push({
      text: `Measurement changes: ${changed.map((c) => `${c.label} ${signed(c.delta)} cm`).join(", ")}.`,
      tone: "neutral",
    });
  }

  if (insights.length === 0) {
    insights.push({
      text: "Log your weight or measurements to track body changes.",
      tone: "neutral",
    });
  }
  return insights;
}

// ── Nutrition ─────────────────────────────────────────────────────────────

/** Protein targets in g per kg of bodyweight (ISSN position stand range). */
const PROTEIN_GOOD = 1.6;
const PROTEIN_MIN = 1.2;

export function getNutritionInsights(
  n: NutritionPayload,
  bodyweightKg?: number | null,
): Insight[] {
  if (n.loggedDays === 0) {
    return [{ text: "No meals logged in this period.", tone: "neutral" }];
  }

  const insights: Insight[] = [];
  const coverage = n.loggedDays / n.rangeDays;

  if (coverage < 0.5) {
    insights.push({
      text: `You logged meals on ${n.loggedDays} of ${n.rangeDays} days. These averages may not match what you really eat.`,
      tone: "warning",
    });
  }

  const { calories, protein } = n.averages;
  const proteinShare =
    calories > 0 ? Math.round(((protein * 4) / calories) * 100) : 0;

  if (bodyweightKg && bodyweightKg > 0) {
    const perKg = protein / bodyweightKg;
    const base = `You average ${fmt(protein)} g of protein a day, about ${fmt(perKg)} g per kg of bodyweight.`;
    if (perKg >= PROTEIN_GOOD) {
      insights.push({
        text: `${base} That's enough to build muscle.`,
        tone: "positive",
      });
    } else if (perKg >= PROTEIN_MIN) {
      insights.push({
        text: `${base} Aim for ${PROTEIN_GOOD} g/kg (about ${grouped(bodyweightKg * PROTEIN_GOOD)} g) to grow faster.`,
        tone: "neutral",
      });
    } else {
      insights.push({
        text: `${base} That's low for lifting. Aim for ${PROTEIN_GOOD} g/kg (about ${grouped(bodyweightKg * PROTEIN_GOOD)} g).`,
        tone: "warning",
      });
    }
  } else {
    insights.push({
      text: `You average ${grouped(calories)} kcal and ${fmt(protein)} g of protein a day. Log your weight to check your protein per kg.`,
      tone: "neutral",
    });
  }

  if (calories > 0) {
    insights.push({
      text: `Protein makes up ${proteinShare}% of your calories (${grouped(calories)} kcal a day on the days you logged).`,
      tone: "neutral",
    });
  }
  return insights;
}

// ── Highlights ────────────────────────────────────────────────────────────

/**
 * The page's headline: the most important insight from each section, best
 * news first. Every input is optional because each section loads (and can
 * fail) on its own.
 */
export function buildHighlights(data: {
  prs?: PrsPayload;
  volume?: VolumePayload;
  consistency?: ConsistencyPayload;
  muscleGroups?: MuscleGroupsPayload;
  nutrition?: NutritionPayload;
  bodyweightKg?: number | null;
}): Insight[] {
  const picks: Insight[] = [];

  if (data.prs && data.prs.totalPRs > 0) {
    picks.push(getStrengthInsights(data.prs)[0]);
  }
  if (data.consistency) {
    const first = getConsistencyInsights(data.consistency)[0];
    if (first && first.tone !== "neutral") picks.push(first);
  }
  if (data.volume) {
    const v = getVolumeInsight(data.volume);
    if (v.tone !== "neutral") picks.push(v);
  }
  if (data.prs) {
    const flagged = getStrengthInsights(data.prs).find(
      (i) => i.tone === "negative" || i.tone === "warning",
    );
    if (flagged) picks.push(flagged);
  }
  if (data.muscleGroups) {
    const warning = getMuscleBalanceInsights(data.muscleGroups).find(
      (i) => i.tone === "warning",
    );
    if (warning) picks.push(warning);
  }
  if (data.nutrition) {
    const warning = getNutritionInsights(
      data.nutrition,
      data.bodyweightKg,
    ).find((i) => i.tone === "warning");
    if (warning) picks.push(warning);
  }

  const order = { positive: 0, negative: 1, warning: 2, neutral: 3 } as const;
  const sorted = picks
    .sort((a, b) => order[a.tone] - order[b.tone])
    .slice(0, 4);

  if (sorted.length === 0) {
    return [
      {
        text: "Nothing stands out yet. Keep logging workouts, meals and weigh-ins and highlights will show up here.",
        tone: "neutral",
      },
    ];
  }
  return sorted;
}
