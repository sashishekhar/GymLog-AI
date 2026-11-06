/**
 * Daily calorie and macro targets. Pure functions, shared by the API and the
 * nutrition page.
 *
 * - BMR: Mifflin-St Jeor, the most accurate of the simple equations for
 *   non-obese adults.
 * - TDEE: BMR × an activity factor (the standard 1.2–1.9 scale).
 * - Goal: −20 % to lose fat, +10 % to build muscle (a lean bulk). A cut never
 *   goes below BMR or 1,500 / 1,200 kcal (men / women).
 * - Protein: 2.2 g/kg on a cut (keeps muscle in a deficit), 1.8 g/kg
 *   otherwise. Fat: 25 % of calories. Carbs: the rest.
 */

export type Sex = "MALE" | "FEMALE";
export type ActivityLevel =
  "SEDENTARY" | "LIGHT" | "MODERATE" | "ACTIVE" | "VERY_ACTIVE";
export type NutritionGoal = "CUT" | "MAINTAIN" | "BULK";

export const ACTIVITY_LEVELS: Record<
  ActivityLevel,
  { factor: number; label: string; hint: string }
> = {
  SEDENTARY: {
    factor: 1.2,
    label: "Sedentary",
    hint: "Desk job, little exercise",
  },
  LIGHT: { factor: 1.375, label: "Light", hint: "Training 1–3 days a week" },
  MODERATE: {
    factor: 1.55,
    label: "Moderate",
    hint: "Training 3–5 days a week",
  },
  ACTIVE: { factor: 1.725, label: "Active", hint: "Training 6–7 days a week" },
  VERY_ACTIVE: {
    factor: 1.9,
    label: "Very active",
    hint: "Hard training and a physical job",
  },
};

export const GOALS: Record<
  NutritionGoal,
  { factor: number; proteinPerKg: number; label: string }
> = {
  CUT: { factor: 0.8, proteinPerKg: 2.2, label: "Lose fat" },
  MAINTAIN: { factor: 1, proteinPerKg: 1.8, label: "Maintain" },
  BULK: { factor: 1.1, proteinPerKg: 1.8, label: "Build muscle" },
};

const MIN_CALORIES: Record<Sex, number> = { MALE: 1500, FEMALE: 1200 };
const FAT_SHARE = 0.25;

export interface TargetInput {
  sex: Sex;
  age: number;
  heightCm: number;
  weightKg: number;
  activityLevel: ActivityLevel;
  goal: NutritionGoal;
}

export interface Targets {
  bmr: number;
  tdee: number;
  calories: number;
  protein: number;
  carbs: number;
  fat: number;
}

/** Mifflin-St Jeor resting energy, kcal/day. */
export function bmrFor(
  input: Pick<TargetInput, "sex" | "age" | "heightCm" | "weightKg">,
): number {
  const base = 10 * input.weightKg + 6.25 * input.heightCm - 5 * input.age;
  return base + (input.sex === "MALE" ? 5 : -161);
}

const round10 = (n: number) => Math.round(n / 10) * 10;

export function computeTargets(input: TargetInput): Targets {
  const bmr = bmrFor(input);
  const tdee = bmr * ACTIVITY_LEVELS[input.activityLevel].factor;
  const goal = GOALS[input.goal];

  let calories = tdee * goal.factor;
  if (input.goal === "CUT") {
    calories = Math.max(calories, bmr, MIN_CALORIES[input.sex]);
  }
  calories = round10(calories);

  const protein = Math.round(input.weightKg * goal.proteinPerKg);
  const fat = Math.round((calories * FAT_SHARE) / 9);
  const carbs = Math.max(0, Math.round((calories - protein * 4 - fat * 9) / 4));

  return {
    bmr: Math.round(bmr),
    tdee: Math.round(tdee),
    calories,
    protein,
    carbs,
    fat,
  };
}

/** Age in whole years from a birth year (the day is not stored). */
export function ageFrom(birthYear: number, now: Date = new Date()): number {
  return now.getFullYear() - birthYear;
}

/** Oldest and youngest birth years the calculator accepts (13–100). */
export function birthYearRange(now: Date = new Date()) {
  const year = now.getFullYear();
  return { min: year - 100, max: year - 13 };
}
