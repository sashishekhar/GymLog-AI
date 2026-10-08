/**
 * Calendar math in the USER'S timezone — used by every route that has to
 * decide which day / week / month something belongs to (analytics, the meal
 * list, today's routine, the daily and monthly AI summaries).
 *
 * The routes run on a server whose clock is usually UTC (Vercel), but "which
 * day / which week did this workout happen in" is a question about the user's
 * wall clock. A session finished at 01:00 IST on Tuesday is a Monday-evening
 * workout in UTC — bucketing it with `toISOString()` puts it in the wrong day,
 * and occasionally the wrong week.
 *
 * The client sends its `Date#getTimezoneOffset()` (minutes, positive WEST of
 * UTC — IST is -330) as `?tz=`. Every helper here shifts the instant by that
 * offset and then reads the UTC fields, which now hold the user's wall-clock
 * values. Pure functions only: no `Date.now()` inside, `now` is passed in, so
 * all of this is unit-testable.
 */

export const TIME_RANGES = ["7d", "30d", "90d", "1y", "all"] as const;
export type TimeRange = (typeof TIME_RANGES)[number];

const MINUTE_MS = 60_000;
const DAY_MS = 86_400_000;

/** Days covered by each bounded range, counting today as day 1. */
const RANGE_DAYS: Record<Exclude<TimeRange, "all">, number> = {
  "7d": 7,
  "30d": 30,
  "90d": 90,
  "1y": 365,
};

export function parseRange(value: string | null): TimeRange {
  return (TIME_RANGES as readonly string[]).includes(value ?? "")
    ? (value as TimeRange)
    : "30d";
}

/** Parses `?tz=` (minutes). Real offsets lie within ±14h; anything else → UTC. */
export function parseTzOffset(value: string | null): number {
  const parsed = Number(value);
  if (!Number.isInteger(parsed) || Math.abs(parsed) > 14 * 60) return 0;
  return parsed;
}

/** The instant whose UTC fields equal the user's wall clock at `date`. */
function toWall(date: Date, tz: number): Date {
  return new Date(date.getTime() - tz * MINUTE_MS);
}

/** Inverse of `toWall`. */
function fromWall(wall: Date, tz: number): Date {
  return new Date(wall.getTime() + tz * MINUTE_MS);
}

function pad(n: number): string {
  return String(n).padStart(2, "0");
}

/** User-local calendar day, `YYYY-MM-DD`. */
export function dayKey(date: Date, tz: number): string {
  const w = toWall(date, tz);
  return `${w.getUTCFullYear()}-${pad(w.getUTCMonth() + 1)}-${pad(w.getUTCDate())}`;
}

/** User-local calendar month, `YYYY-MM`. */
export function monthKey(date: Date, tz: number): string {
  const w = toWall(date, tz);
  return `${w.getUTCFullYear()}-${pad(w.getUTCMonth() + 1)}`;
}

/** Midnight (user-local) at the start of `date`'s day, as a real instant. */
export function startOfDay(date: Date, tz: number): Date {
  const w = toWall(date, tz);
  w.setUTCHours(0, 0, 0, 0);
  return fromWall(w, tz);
}

/** Midnight (user-local) on the Monday of `date`'s week. */
export function startOfWeek(date: Date, tz: number): Date {
  const w = toWall(date, tz);
  w.setUTCHours(0, 0, 0, 0);
  const daysSinceMonday = (w.getUTCDay() + 6) % 7;
  w.setUTCDate(w.getUTCDate() - daysSinceMonday);
  return fromWall(w, tz);
}

/**
 * Week key = the user-local date of that week's Monday (`YYYY-MM-DD`).
 * Unlike "2026-W41" it sorts correctly, never splits a week across a year
 * boundary, and doubles as a readable chart label ("Week of Oct 5").
 */
export function weekKey(date: Date, tz: number): string {
  return dayKey(startOfWeek(date, tz), tz);
}

/**
 * Start of a range: user-local midnight `N-1` days before today, so "Last 7
 * days" means today plus the 6 previous calendar days. `all` has no fixed
 * start — routes derive it from the user's earliest record.
 */
export function rangeStart(
  range: TimeRange,
  now: Date,
  tz: number,
): Date | null {
  if (range === "all") return null;
  const start = startOfDay(now, tz);
  start.setTime(start.getTime() - (RANGE_DAYS[range] - 1) * DAY_MS);
  return start;
}

/** Whole calendar days from `start` to `now`, inclusive. Never below 1. */
export function daysInRange(start: Date, now: Date, tz: number): number {
  const from = startOfDay(start, tz).getTime();
  const to = startOfDay(now, tz).getTime();
  return Math.max(1, Math.round((to - from) / DAY_MS) + 1);
}

/** Every day key from `start` to `end`, inclusive. */
export function dayKeysBetween(start: Date, end: Date, tz: number): string[] {
  const keys: string[] = [];
  const last = dayKey(end, tz);
  const cursor = startOfDay(start, tz);
  // Step by noon to stay clear of any DST edge before truncating to the day.
  cursor.setTime(cursor.getTime() + DAY_MS / 2);
  for (let guard = 0; guard < 4000; guard++) {
    const key = dayKey(cursor, tz);
    keys.push(key);
    if (key >= last) break;
    cursor.setTime(cursor.getTime() + DAY_MS);
  }
  return keys;
}

/** Every Monday-week key from `start`'s week to `end`'s week, inclusive. */
export function weekKeysBetween(start: Date, end: Date, tz: number): string[] {
  const keys: string[] = [];
  const last = weekKey(end, tz);
  const cursor = startOfWeek(start, tz);
  cursor.setTime(cursor.getTime() + DAY_MS / 2);
  for (let guard = 0; guard < 600; guard++) {
    const key = weekKey(cursor, tz);
    keys.push(key);
    if (key >= last) break;
    cursor.setTime(cursor.getTime() + 7 * DAY_MS);
  }
  return keys;
}

/** Every month key from `start`'s month to `end`'s month, inclusive. */
export function monthKeysBetween(start: Date, end: Date, tz: number): string[] {
  const keys: string[] = [];
  const last = monthKey(end, tz);
  const w = toWall(start, tz);
  let year = w.getUTCFullYear();
  let month = w.getUTCMonth();
  for (let guard = 0; guard < 600; guard++) {
    const key = `${year}-${pad(month + 1)}`;
    keys.push(key);
    if (key >= last) break;
    month += 1;
    if (month === 12) {
      month = 0;
      year += 1;
    }
  }
  return keys;
}

const DAY_NAMES = [
  "SUNDAY",
  "MONDAY",
  "TUESDAY",
  "WEDNESDAY",
  "THURSDAY",
  "FRIDAY",
  "SATURDAY",
] as const;

/** The user's weekday at `date`, as the DayOfWeek enum value ("MONDAY"). */
export function weekdayName(
  date: Date,
  tz: number,
): (typeof DAY_NAMES)[number] {
  return DAY_NAMES[toWall(date, tz).getUTCDay()];
}

const DATE_KEY = /^(\d{4})-(\d{2})-(\d{2})$/;

/** A valid `YYYY-MM-DD`, or null. */
export function parseDateKey(value: string | null): string | null {
  const m = value?.match(DATE_KEY);
  if (!m) return null;
  const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])];
  const date = new Date(Date.UTC(y, mo - 1, d));
  return date.getUTCMonth() === mo - 1 && date.getUTCDate() === d
    ? value
    : null;
}

/**
 * The instants bounding the user's calendar day `dateKey`: [start, end).
 * "2026-10-08" in India (tz -330) is 2026-10-07T18:30Z → 2026-10-08T18:30Z.
 * The server's own clock (UTC on Vercel) is never involved.
 */
export function dayWindow(
  dateKey: string,
  tz: number,
): { start: Date; end: Date } {
  const [y, m, d] = dateKey.split("-").map(Number);
  const start = fromWall(new Date(Date.UTC(y, m - 1, d)), tz);
  return { start, end: new Date(start.getTime() + DAY_MS) };
}

/** The instants bounding the user's calendar month `YYYY-MM`: [start, end). */
export function monthWindow(
  year: number,
  month: number,
  tz: number,
): { start: Date; end: Date } {
  return {
    start: fromWall(new Date(Date.UTC(year, month - 1, 1)), tz),
    end: fromWall(new Date(Date.UTC(year, month, 1)), tz),
  };
}

/** `?tz=` from a request (minutes, as Date#getTimezoneOffset). Missing → UTC,
 *  which matches what older clients got from a UTC server. */
export function requestTz(request: Request): number {
  return parseTzOffset(new URL(request.url).searchParams.get("tz"));
}

export interface AnalyticsParams {
  range: TimeRange;
  tz: number;
  now: Date;
  /** `null` for `all` — the route picks the earliest record as the start. */
  start: Date | null;
}

/** Reads `?range=` and `?tz=` once so every analytics route agrees on them. */
export function parseAnalyticsParams(
  request: Request,
  now = new Date(),
): AnalyticsParams {
  const { searchParams } = new URL(request.url);
  const range = parseRange(searchParams.get("range"));
  const tz = parseTzOffset(searchParams.get("tz"));
  return { range, tz, now, start: rangeStart(range, now, tz) };
}
