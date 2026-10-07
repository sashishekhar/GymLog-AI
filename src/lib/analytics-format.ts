import type { Bucket } from "./analytics-types";

/**
 * Display formatting for analytics numbers and bucket keys. Bucket keys are
 * already user-local calendar dates (`YYYY-MM-DD` / `YYYY-MM`), so they are
 * parsed AND formatted in UTC — formatting them in the browser's zone would
 * shift "2026-10-05" back to Oct 4 for anyone west of UTC.
 */

const MONTHS = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
];

/** 1 decimal, trailing `.0` dropped: 2 → "2", 2.25 → "2.3". */
export function fmt(n: number): string {
  const rounded = Math.round(n * 10) / 10;
  return Number.isInteger(rounded) ? String(rounded) : rounded.toFixed(1);
}

/** 12 400 → "12.4k", 1 250 000 → "1.3M", 950 → "950". */
export function compact(n: number): string {
  const abs = Math.abs(n);
  if (abs >= 1_000_000) return `${fmt(n / 1_000_000)}M`;
  if (abs >= 10_000) return `${Math.round(n / 1000)}k`;
  if (abs >= 1_000) return `${fmt(n / 1000)}k`;
  return String(Math.round(n));
}

/** Grouped integer: 12400 → "12,400". */
export function grouped(n: number): string {
  return Math.round(n).toLocaleString("en-US");
}

/** Signed delta: 2.5 → "+2.5", -1 → "−1", 0 → "0". */
export function signed(n: number): string {
  if (Math.abs(n) < 0.05) return "0";
  return n > 0 ? `+${fmt(n)}` : `−${fmt(Math.abs(n))}`;
}

function parseKey(key: string): { year: number; month: number; day: number } {
  const [year, month, day] = key.split("-").map(Number);
  return { year, month: (month ?? 1) - 1, day: day ?? 1 };
}

/** Short axis label for a bucket key: "Oct 5" for days/weeks, "Oct" for months
 *  (with the year on January so long ranges stay readable). */
export function bucketLabel(key: string, bucket: Bucket): string {
  const { year, month, day } = parseKey(key);
  if (bucket === "month") {
    return month === 0 ? `Jan ’${String(year).slice(2)}` : MONTHS[month];
  }
  return `${MONTHS[month]} ${day}`;
}

/** Long label for tooltips: "Mon, Oct 5", "Week of Oct 5", "October 2026". */
export function bucketTitle(key: string, bucket: Bucket): string {
  const { year, month, day } = parseKey(key);
  const date = new Date(Date.UTC(year, month, day));
  if (bucket === "month") {
    return date.toLocaleDateString("en-US", {
      month: "long",
      year: "numeric",
      timeZone: "UTC",
    });
  }
  const short = `${MONTHS[month]} ${day}`;
  if (bucket === "week") return `Week of ${short}`;
  const weekday = date.toLocaleDateString("en-US", {
    weekday: "short",
    timeZone: "UTC",
  });
  return `${weekday}, ${short}`;
}

/** An ISO instant as the viewer's local date: "Oct 5, 2026". */
export function shortDate(iso: string): string {
  return new Date(iso).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

/** Plural helper: plural(3, "week") → "3 weeks". */
export function plural(
  n: number,
  word: string,
  pluralWord = `${word}s`,
): string {
  return `${fmt(n)} ${n === 1 ? word : pluralWord}`;
}
