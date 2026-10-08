/**
 * The injury profile: which exercises load which body areas, and what to do
 * instead. Pure and shared — the session route uses it to swap exercises when
 * a workout starts, the active workout screen to warn about exercises added
 * by hand, and the next-workout AI to keep risky lifts out of its catalog.
 *
 * Swaps happen per WORKOUT, never by editing templates: clear the injury and
 * the original plan comes back untouched.
 *
 * Swap targets are names from the public exercise library. If an area has no
 * safe swap for a lift, the exercise stays in the workout with a warning —
 * the app never silently drops work.
 */

export const INJURY_REGIONS = [
  "LOWER_BACK",
  "SHOULDER",
  "KNEE",
  "ELBOW",
  "WRIST",
] as const;
export type InjuryRegion = (typeof INJURY_REGIONS)[number];

export const REGION_LABELS: Record<InjuryRegion, string> = {
  LOWER_BACK: "Lower back",
  SHOULDER: "Shoulder",
  KNEE: "Knee",
  ELBOW: "Elbow",
  WRIST: "Wrist",
};

interface Rule {
  /** Matched against the lower-cased exercise name (so clones like "Tempo Squat" match too). */
  pattern: RegExp;
  regions: InjuryRegion[];
  /** Per-region swap to a public library exercise; missing → warn only. */
  swaps?: Partial<Record<InjuryRegion, string>>;
}

/**
 * First matching rule wins, so specific patterns come before general ones
 * ("goblet squat" before "squat", "dumbbell bench" before "bench").
 */
const RULES: Rule[] = [
  // ── Spine-loaded hinges & rows ──
  {
    pattern: /romanian|stiff[- ]leg|\brdl\b/,
    regions: ["LOWER_BACK"],
    swaps: { LOWER_BACK: "Leg Curl" },
  },
  {
    pattern: /deadlift/,
    regions: ["LOWER_BACK"],
    swaps: { LOWER_BACK: "Leg Curl" },
  },
  {
    pattern: /good morning/,
    regions: ["LOWER_BACK"],
    swaps: { LOWER_BACK: "Leg Curl" },
  },
  {
    pattern: /barbell row|pendlay|t-bar row|bent[- ]over/,
    regions: ["LOWER_BACK"],
    swaps: { LOWER_BACK: "Seated Cable Row" },
  },

  // ── Squat family ──
  {
    pattern: /goblet squat/,
    regions: ["KNEE"],
    swaps: { KNEE: "Glute Bridge" },
  },
  {
    pattern: /bulgarian|split squat|lunge/,
    regions: ["KNEE"],
    swaps: { KNEE: "Glute Bridge" },
  },
  { pattern: /hack squat/, regions: ["KNEE"], swaps: { KNEE: "Hip Thrust" } },
  {
    pattern: /front squat/,
    regions: ["LOWER_BACK", "KNEE", "WRIST"],
    swaps: { LOWER_BACK: "Leg Press", KNEE: "Hip Thrust", WRIST: "Leg Press" },
  },
  {
    pattern: /squat/,
    regions: ["LOWER_BACK", "KNEE"],
    swaps: { LOWER_BACK: "Leg Press", KNEE: "Hip Thrust" },
  },
  { pattern: /leg extension/, regions: ["KNEE"], swaps: { KNEE: "Leg Curl" } },
  { pattern: /leg press/, regions: ["KNEE"], swaps: { KNEE: "Hip Thrust" } },
  {
    pattern: /box jump|sled push|jump rope|burpee/,
    regions: ["KNEE"],
    swaps: { KNEE: "Cycling" },
  },

  // ── Pressing ──
  // Shoulder-friendly presses (free hand path) — listed so "bench press"
  // below doesn't catch them. NOT "seated dumbbell press", which is overhead.
  { pattern: /dumbbell bench|incline dumbbell press/, regions: [] },
  {
    pattern: /close[- ]grip bench/,
    regions: ["SHOULDER", "ELBOW"],
    swaps: { SHOULDER: "Tricep Pushdown", ELBOW: "Tricep Pushdown" },
  },
  {
    pattern: /bench press/,
    regions: ["SHOULDER"],
    swaps: { SHOULDER: "Dumbbell Bench Press" },
  },
  {
    pattern:
      /overhead press|military|arnold|shoulder press|seated dumbbell press|push press/,
    regions: ["SHOULDER"],
    swaps: { SHOULDER: "Lateral Raise" },
  },
  {
    pattern: /upright row/,
    regions: ["SHOULDER", "WRIST"],
    swaps: { SHOULDER: "Lateral Raise", WRIST: "Lateral Raise" },
  },
  {
    pattern: /pike push/,
    regions: ["SHOULDER", "WRIST"],
    swaps: { SHOULDER: "Lateral Raise", WRIST: "Lateral Raise" },
  },
  {
    pattern: /dip/,
    regions: ["SHOULDER", "ELBOW"],
    swaps: { SHOULDER: "Tricep Pushdown", ELBOW: "Cable Fly" },
  },
  {
    pattern: /diamond push/,
    regions: ["WRIST", "ELBOW"],
    swaps: { WRIST: "Tricep Pushdown", ELBOW: "Pec Deck" },
  },
  {
    pattern: /push[- ]?up/,
    regions: ["WRIST", "SHOULDER"],
    swaps: { WRIST: "Pec Deck", SHOULDER: "Pec Deck" },
  },

  // ── Pulling ──
  {
    pattern: /pull[- ]?up|chin[- ]?up/,
    regions: ["SHOULDER", "ELBOW"],
    swaps: { SHOULDER: "Seated Cable Row", ELBOW: "Lat Pulldown" },
  },

  // ── Arms ──
  {
    pattern: /skull|french press|overhead tricep/,
    regions: ["ELBOW"],
    swaps: { ELBOW: "Tricep Pushdown" },
  },
  {
    pattern: /barbell curl|preacher/,
    regions: ["WRIST", "ELBOW"],
    swaps: { WRIST: "Hammer Curl", ELBOW: "Hammer Curl" },
  },
];

const ruleFor = (exerciseName: string): Rule | undefined => {
  const name = exerciseName.toLowerCase();
  return RULES.find((rule) => rule.pattern.test(name));
};

/** Body areas an exercise puts meaningful load on. */
export function stressedRegions(exerciseName: string): InjuryRegion[] {
  return ruleFor(exerciseName)?.regions ?? [];
}

export type InjuryDecision =
  | { action: "ok" }
  | { action: "swap"; region: InjuryRegion; swapTo: string }
  | { action: "warn"; region: InjuryRegion };

/**
 * What to do with an exercise given the user's active injuries: keep it, swap
 * it for a safer library exercise, or keep it with a warning when no swap
 * exists. A swap that would itself load another injured area is rejected.
 */
export function decideForInjuries(
  exerciseName: string,
  active: readonly InjuryRegion[],
): InjuryDecision {
  const rule = ruleFor(exerciseName);
  if (!rule) return { action: "ok" };
  const hit = rule.regions.filter((r) => active.includes(r));
  if (hit.length === 0) return { action: "ok" };

  for (const region of hit) {
    const swapTo = rule.swaps?.[region];
    if (!swapTo) continue;
    const swapStresses = stressedRegions(swapTo);
    if (swapStresses.some((r) => active.includes(r))) continue;
    return { action: "swap", region, swapTo };
  }
  return { action: "warn", region: hit[0] };
}

/** What flagging an area does, in the user's terms (shown in the profile). */
export const REGION_EXAMPLES: Record<InjuryRegion, string> = {
  LOWER_BACK:
    "Squat → Leg Press, Deadlift → Leg Curl, Barbell Row → Seated Cable Row",
  SHOULDER:
    "Overhead Press → Lateral Raise, Bench Press → Dumbbell Bench Press, Dips → Tricep Pushdown",
  KNEE: "Squat → Hip Thrust, Lunges → Glute Bridge, Leg Extension → Leg Curl",
  ELBOW: "Skull Crushers → Tricep Pushdown, Close-Grip Bench → Tricep Pushdown",
  WRIST: "Push-ups → Pec Deck, Barbell Curl → Hammer Curl",
};
