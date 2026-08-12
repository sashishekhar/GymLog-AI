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
 * Computes the current consecutive-day streak that is still "live".
 * A streak that ended today, or is still active from yesterday (the user
 * just hasn't trained yet today), counts. Gaps of a full day break it.
 */
export function computeStreak(
  sessionDates: Date[],
  today = new Date(),
): number {
  if (sessionDates.length === 0) return 0;

  const daySet = new Set(sessionDates.map(toDayKey));

  // Count backwards from the trailing edge: today if trained today,
  // otherwise yesterday (streak still live). A gap breaks the chain.
  const todayKey = toDayKey(today);
  const cursor = daySet.has(todayKey) ? today : yester(today);
  let streak = 0;

  let day = cursor;
  while (daySet.has(toDayKey(day))) {
    streak += 1;
    day = yester(day);
  }

  return streak;
}

function yester(date: Date): Date {
  const d = new Date(date);
  d.setDate(d.getDate() - 1);
  return d;
}
