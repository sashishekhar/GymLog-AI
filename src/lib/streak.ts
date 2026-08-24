/**
 * Bunch of dates (e.g. workout start times) into their local calendar day.
 * Uses the local date so "streak" matches what the user sees in their
 * timezone, not a server-absolute UTC day.
 */
function toDayKey(date: Date): string {
  return [
    date.getFullYear(),
    String(date.getMonth() + 1).padStart(2, "0"),
    String(date.getDate()).padStart(2, "0"),
  ].join("-");
}

/**
 * Day names for routine lookup (matches Prisma DAY_NAMES).
 */
const DAY_NAMES = [
  "SUNDAY",
  "MONDAY",
  "TUESDAY",
  "WEDNESDAY",
  "THURSDAY",
  "FRIDAY",
  "SATURDAY",
] as const;

/**
 * Computes the current consecutive-day streak that is still "live".
 * A streak that ended today, or is still active from yesterday (the user
 * just hasn't trained yet today), counts. Gaps of a full day break it.
 *
 * Rest days (scheduled in the user's routine) do NOT break the streak.
 * They do NOT increase the streak either - only completed workouts do.
 * Rest days simply act as "bridges" that allow the streak to continue
 * across days where no workout was expected.
 *
 * @param sessionDates - Array of workout completion dates
 * @param today - Reference date (defaults to now)
 * @param restDayNames - Set of day names that are rest days (e.g., "MONDAY", "WEDNESDAY")
 */
export function computeStreak(
  sessionDates: Date[],
  today: Date = new Date(),
  restDayNames: Set<string> = new Set(),
): number {
  if (sessionDates.length === 0) return 0;

  const workoutDaySet = new Set(sessionDates.map(toDayKey));

  // Count backwards from the trailing edge: today if trained today,
  // otherwise yesterday (streak still live). A gap breaks the chain.
  const todayKey = toDayKey(today);
  const cursor = workoutDaySet.has(todayKey) ? today : yester(today);
  let streak = 0;

  let day = cursor;
  while (true) {
    const dayKey = toDayKey(day);
    const hasWorkout = workoutDaySet.has(dayKey);
    const dayName = DAY_NAMES[day.getDay()];
    const isRestDay = restDayNames.has(dayName);

    if (hasWorkout) {
      // Only actual workouts increase the streak
      streak += 1;
      day = yester(day);
    } else if (isRestDay) {
      // Rest days don't break the streak, but don't increase it either.
      // Just continue checking backwards.
      day = yester(day);
    } else {
      // Missed workout day (not a rest day) - streak broken
      break;
    }
  }

  return streak;
}

function yester(date: Date): Date {
  const d = new Date(date);
  d.setDate(d.getDate() - 1);
  return d;
}
