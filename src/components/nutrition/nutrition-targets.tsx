"use client";

import { useEffect, useState } from "react";
import { Dialog } from "radix-ui";
import { Pencil, Target } from "lucide-react";

import { LoadingDots } from "@/components/ui/loading-dots";
import { cn } from "@/lib/utils";
import {
  ACTIVITY_LEVELS,
  GOALS,
  birthYearRange,
  type ActivityLevel,
  type NutritionGoal,
  type Sex,
  type Targets,
} from "@/lib/nutrition/targets";

export interface NutritionProfileValues {
  sex: Sex;
  birthYear: number;
  heightCm: number;
  weightKg: number;
  activityLevel: ActivityLevel;
  goal: NutritionGoal;
}

export interface TargetsData {
  profile: NutritionProfileValues | null;
  latestWeighIn: { weightKg: number; loggedAt: string } | null;
  weightKg: number | null;
  targets: Targets | null;
}

type Totals = { calories: number; protein: number; carbs: number; fat: number };

const ROWS: Array<{ key: keyof Totals; label: string; unit: string }> = [
  { key: "calories", label: "Calories", unit: "kcal" },
  { key: "protein", label: "Protein", unit: "g" },
  { key: "carbs", label: "Carbs", unit: "g" },
  { key: "fat", label: "Fat", unit: "g" },
];

/**
 * The day's intake against the user's targets: one bar per macro with what's
 * left (or how far over). Without a profile it's a prompt to set one up.
 */
export function TargetsPanel({
  data,
  consumed,
  onEdit,
}: {
  data: TargetsData | undefined;
  consumed: Totals;
  onEdit: () => void;
}) {
  if (!data) return null;

  if (!data.targets || !data.profile) {
    return (
      <div className="flex flex-col gap-3 rounded-xl border border-[#eeff00]/20 bg-[#eeff00]/5 p-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex gap-3">
          <Target
            className="mt-0.5 h-5 w-5 shrink-0 text-[#eeff00]"
            aria-hidden
          />
          <div>
            <p className="text-sm font-semibold text-white">
              How much should you eat?
            </p>
            <p className="mt-0.5 text-sm text-[#94a3b8]">
              Set your goal to get a daily calorie and protein target.
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={onEdit}
          className="glass-button-lime shrink-0 cursor-pointer px-4 py-2 text-sm"
        >
          Set targets
        </button>
      </div>
    );
  }

  const { targets, profile } = data;
  return (
    <div className="rounded-xl border border-white/10 bg-white/[0.03] p-4">
      <div className="mb-3 flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-sm font-semibold text-white">
            Daily targets · {GOALS[profile.goal].label}
          </p>
          <p className="mt-0.5 text-xs text-[#94a3b8]">
            Maintenance ≈ {targets.tdee.toLocaleString()} kcal at{" "}
            {data.weightKg} kg
          </p>
        </div>
        <button
          type="button"
          onClick={onEdit}
          aria-label="Edit targets"
          className="inline-flex shrink-0 cursor-pointer items-center gap-1 rounded-lg px-2 py-1 text-xs text-[#94a3b8] transition hover:text-white"
        >
          <Pencil className="h-3.5 w-3.5" aria-hidden />
          Edit
        </button>
      </div>
      <ul className="space-y-3">
        {ROWS.map(({ key, label, unit }) => {
          const target = targets[key];
          const eaten = Math.round(consumed[key]);
          const left = target - eaten;
          const pct = target > 0 ? Math.min(100, (eaten / target) * 100) : 0;
          const over = left < 0;
          return (
            <li key={key}>
              <div className="flex items-baseline justify-between gap-2 text-sm">
                <span className="text-white">{label}</span>
                <span className="text-[#94a3b8] tabular-nums">
                  <span className="font-semibold text-white">
                    {eaten.toLocaleString()}
                  </span>{" "}
                  / {target.toLocaleString()} {unit}
                </span>
              </div>
              <div
                className="mt-1 h-2 overflow-hidden rounded-full bg-white/10"
                role="progressbar"
                aria-label={`${label}: ${eaten} of ${target} ${unit}`}
                aria-valuemin={0}
                aria-valuemax={target}
                aria-valuenow={Math.min(eaten, target)}
              >
                <div
                  className={cn(
                    "h-full rounded-full transition-[width]",
                    over && key === "calories"
                      ? "bg-amber-400"
                      : "bg-[#eeff00]",
                  )}
                  style={{ width: `${pct}%` }}
                />
              </div>
              <p
                className={cn(
                  "mt-0.5 text-xs tabular-nums",
                  over ? "text-amber-300" : "text-[#94a3b8]",
                )}
              >
                {over
                  ? `${Math.abs(left).toLocaleString()} ${unit} over`
                  : `${left.toLocaleString()} ${unit} left`}
              </p>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

function Choice<T extends string>({
  value,
  options,
  onChange,
  label,
}: {
  value: T;
  options: Array<{ value: T; label: string; hint?: string }>;
  onChange: (value: T) => void;
  label: string;
}) {
  return (
    <div role="radiogroup" aria-label={label} className="mt-1 grid gap-2">
      {options.map((option) => (
        <button
          key={option.value}
          type="button"
          role="radio"
          aria-checked={value === option.value}
          onClick={() => onChange(option.value)}
          className={cn(
            "cursor-pointer rounded-xl border px-3 py-2 text-left text-sm transition",
            value === option.value
              ? "border-[#eeff00]/60 bg-[#eeff00]/10 text-white"
              : "border-white/10 bg-white/5 text-[#94a3b8] hover:border-white/20",
          )}
        >
          <span className="font-medium">{option.label}</span>
          {option.hint && (
            <span className="ml-1.5 text-xs text-[#94a3b8]">
              · {option.hint}
            </span>
          )}
        </button>
      ))}
    </div>
  );
}

const inputClass =
  "mt-1 w-full rounded-xl border border-white/10 bg-[#131921]/60 px-3 py-2.5 text-sm text-white outline-none focus:border-[#eeff00]";

/** The form behind "Set targets" / "Edit". */
export function TargetsDialog({
  open,
  onOpenChange,
  data,
  pending,
  error,
  onSubmit,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  data: TargetsData | undefined;
  pending: boolean;
  error: string | null;
  onSubmit: (values: NutritionProfileValues) => void;
}) {
  const profile = data?.profile ?? null;
  const weighIn = data?.latestWeighIn ?? null;
  const years = birthYearRange();

  const [sex, setSex] = useState<Sex>("MALE");
  const [birthYear, setBirthYear] = useState("");
  const [height, setHeight] = useState("");
  const [weight, setWeight] = useState("");
  const [activity, setActivity] = useState<ActivityLevel>("MODERATE");
  const [goal, setGoal] = useState<NutritionGoal>("MAINTAIN");

  // Re-seed from the saved profile each time the dialog opens.
  useEffect(() => {
    if (!open) return;
    setSex(profile?.sex ?? "MALE");
    setBirthYear(profile ? String(profile.birthYear) : "");
    setHeight(profile ? String(profile.heightCm) : "");
    setWeight(
      weighIn
        ? String(weighIn.weightKg)
        : profile
          ? String(profile.weightKg)
          : "",
    );
    setActivity(profile?.activityLevel ?? "MODERATE");
    setGoal(profile?.goal ?? "MAINTAIN");
  }, [open, profile, weighIn]);

  const year = Number(birthYear);
  const heightCm = Number(height);
  const weightKg = Number(weight);
  const problems = [
    !(Number.isInteger(year) && year >= years.min && year <= years.max) &&
      `Birth year between ${years.min} and ${years.max}`,
    !(heightCm >= 120 && heightCm <= 230) && "Height between 120 and 230 cm",
    !(weightKg >= 30 && weightKg <= 300) && "Weight between 30 and 300 kg",
  ].filter((p): p is string => Boolean(p));
  const ready = problems.length === 0;
  const [tried, setTried] = useState(false);
  useEffect(() => {
    if (open) setTried(false);
  }, [open]);

  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-[90] bg-black/60 backdrop-blur-sm" />
        <Dialog.Content className="fixed top-1/2 left-1/2 z-[95] max-h-[90dvh] w-[calc(100vw-2rem)] max-w-md -translate-x-1/2 -translate-y-1/2 overflow-y-auto rounded-2xl border border-white/10 bg-[#131921]/95 p-6 shadow-2xl backdrop-blur-xl">
          <Dialog.Title className="font-heading text-lg font-bold text-white">
            Your daily targets
          </Dialog.Title>
          <Dialog.Description className="mt-2 text-sm leading-6 text-[#94a3b8]">
            Worked out from your body and training with the Mifflin-St Jeor
            equation. They update when you log a new weigh-in.
          </Dialog.Description>
          <form
            className="mt-4 space-y-4"
            noValidate
            onSubmit={(event) => {
              event.preventDefault();
              setTried(true);
              if (!ready) return;
              onSubmit({
                sex,
                birthYear: year,
                heightCm,
                weightKg,
                activityLevel: activity,
                goal,
              });
            }}
          >
            <div>
              <p className="text-sm font-medium text-white">Goal</p>
              <Choice
                label="Goal"
                value={goal}
                onChange={setGoal}
                options={(Object.keys(GOALS) as NutritionGoal[]).map((g) => ({
                  value: g,
                  label: GOALS[g].label,
                }))}
              />
            </div>
            <div>
              <p className="text-sm font-medium text-white">Sex</p>
              <Choice
                label="Sex"
                value={sex}
                onChange={setSex}
                options={[
                  { value: "MALE", label: "Male" },
                  { value: "FEMALE", label: "Female" },
                ]}
              />
            </div>
            <div className="grid grid-cols-3 gap-3">
              <label className="text-sm font-medium text-white">
                Born in
                <input
                  type="number"
                  inputMode="numeric"
                  placeholder="1995"
                  value={birthYear}
                  onChange={(e) => setBirthYear(e.target.value)}
                  className={inputClass}
                />
              </label>
              <label className="text-sm font-medium text-white">
                Height cm
                <input
                  type="number"
                  inputMode="decimal"
                  placeholder="175"
                  value={height}
                  onChange={(e) => setHeight(e.target.value)}
                  className={inputClass}
                />
              </label>
              <label className="text-sm font-medium text-white">
                Weight kg
                <input
                  type="number"
                  inputMode="decimal"
                  placeholder="75"
                  value={weight}
                  onChange={(e) => setWeight(e.target.value)}
                  disabled={Boolean(weighIn)}
                  className={cn(inputClass, "disabled:opacity-60")}
                />
              </label>
            </div>
            {weighIn && (
              <p className="-mt-2 text-xs text-[#94a3b8]">
                Weight comes from your latest weigh-in. Log a new one on the
                Progress page to change it.
              </p>
            )}
            <div>
              <p className="text-sm font-medium text-white">Activity</p>
              <Choice
                label="Activity"
                value={activity}
                onChange={setActivity}
                options={(Object.keys(ACTIVITY_LEVELS) as ActivityLevel[]).map(
                  (a) => ({
                    value: a,
                    label: ACTIVITY_LEVELS[a].label,
                    hint: ACTIVITY_LEVELS[a].hint,
                  }),
                )}
              />
            </div>
            {tried && problems.length > 0 && (
              <p role="alert" className="text-sm text-amber-300">
                {problems.join(". ")}.
              </p>
            )}
            {error && (
              <p role="alert" className="text-sm text-red-400">
                {error}
              </p>
            )}
            <div className="flex justify-end gap-3 pt-2">
              <Dialog.Close asChild>
                <button
                  type="button"
                  className="cursor-pointer rounded-xl border border-white/10 bg-white/5 px-4 py-2 text-sm font-medium text-white transition hover:bg-white/10"
                >
                  Cancel
                </button>
              </Dialog.Close>
              <button
                type="submit"
                disabled={pending}
                aria-busy={pending}
                className="glass-button-lime cursor-pointer px-4 py-2 text-sm disabled:cursor-not-allowed disabled:opacity-50"
              >
                {pending ? <LoadingDots /> : "Save targets"}
              </button>
            </div>
          </form>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
