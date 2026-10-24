import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

/**
 * Returns the LOCAL calendar-day key (YYYY-MM-DD) for a date. This is what the
 * nutrition GET route uses to group meals — it builds a server-local window
 * `new Date("YYYY-MM-DDT00:00:00")` — so query keys must be derived the same
 * way. Do NOT use `toISOString().slice(0, 10)` here: that yields the UTC day,
 * which disagrees with the local-day grouping in any non-UTC timezone, so a
 * meal logged late at night would invalidate a key whose refetch cannot return
 * it (and the dashboard's "CALORIES TODAY" would silently miss it).
 */
export function toLocalDateKey(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

/**
 * The browser's UTC offset in minutes (Date#getTimezoneOffset: India is
 * -330). Sent as `?tz=` to every route that has to decide which calendar day
 * something belongs to, because the server's clock (UTC on Vercel) is not
 * the user's.
 */
export function tzOffset(): number {
  return new Date().getTimezoneOffset();
}

/** A database enum for display: "IN_PROGRESS" → "In progress". */
export function enumLabel(value: string): string {
  const words = value.toLowerCase().replace(/_/g, " ");
  return words.charAt(0).toUpperCase() + words.slice(1);
}
