import { useSyncExternalStore } from "react";

import { ApiError } from "@/lib/api";

/**
 * Sets logged on this phone that the server hasn't confirmed yet, kept in
 * localStorage so closing the app with no signal can't lose them.
 *
 * Every "Log set" tap writes here first, then syncs. The active workout
 * removes the entry when the server confirms; anything left over (the app
 * was closed offline, the server was down) is sent by <SetOutboxSync /> the
 * next time GymLog opens with a connection. The server de-duplicates by
 * clientId, so sending an entry twice can never create two sets.
 */
export interface OutboxEntry {
  clientId: string;
  /** Clerk user id, or "demo": on a shared phone, sets only sync to the
   *  account that logged them. Null if who was signed in wasn't known yet;
   *  any account may send those (the server still checks ownership). */
  ownerId: string | null;
  sessionId: string;
  workoutExerciseId: string;
  weightKg?: number;
  reps?: number;
  rpe?: number;
  notes?: string;
  queuedAt: number;
}

const STORAGE_KEY = "gymlog:set-outbox:v1";
/** Old enough that the workout is long gone; stop trying. */
export const MAX_AGE_MS = 30 * 24 * 60 * 60 * 1000;
const NONE: OutboxEntry[] = [];

let entries: OutboxEntry[] | null = null;
const listeners = new Set<() => void>();

const isEntry = (value: unknown): value is OutboxEntry => {
  const e = value as Partial<OutboxEntry> | null;
  return (
    !!e &&
    typeof e.clientId === "string" &&
    (typeof e.ownerId === "string" || e.ownerId === null) &&
    typeof e.sessionId === "string" &&
    typeof e.workoutExerciseId === "string" &&
    typeof e.queuedAt === "number"
  );
};

function load(): OutboxEntry[] {
  if (entries) return entries;
  if (typeof window === "undefined") return NONE;
  try {
    const parsed: unknown = JSON.parse(
      localStorage.getItem(STORAGE_KEY) ?? "[]",
    );
    const cutoff = Date.now() - MAX_AGE_MS;
    entries = Array.isArray(parsed)
      ? parsed.filter(isEntry).filter((e) => e.queuedAt > cutoff)
      : [];
  } catch {
    entries = [];
  }
  return entries;
}

function save(next: OutboxEntry[]) {
  entries = next;
  try {
    if (next.length) localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    else localStorage.removeItem(STORAGE_KEY);
  } catch {
    // Storage full or blocked: still held in memory for this visit.
  }
  listeners.forEach((listener) => listener());
}

export function outboxEntries(): OutboxEntry[] {
  return load();
}

export function addToOutbox(entry: OutboxEntry) {
  save([...load().filter((e) => e.clientId !== entry.clientId), entry]);
}

export function removeFromOutbox(clientId: string) {
  const current = load();
  if (current.some((e) => e.clientId === clientId)) {
    save(current.filter((e) => e.clientId !== clientId));
  }
}

function removeWhere(match: (entry: OutboxEntry) => boolean) {
  const current = load();
  if (current.some(match)) save(current.filter((e) => !match(e)));
}

/** Forget an account's waiting sets (the account was just deleted). */
export const clearOutboxFor = (ownerId: string) =>
  removeWhere((e) => e.ownerId === ownerId);

/** Forget a workout's waiting sets (the workout was just discarded). */
export const clearOutboxForSession = (sessionId: string) =>
  removeWhere((e) => e.sessionId === sessionId);

function subscribe(listener: () => void) {
  listeners.add(listener);
  // Another tab changed it: re-read.
  const onStorage = (event: StorageEvent) => {
    if (event.key !== STORAGE_KEY) return;
    entries = null;
    listener();
  };
  window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", onStorage);
  };
}

/** Live list of unconfirmed sets (empty during server render). */
export function useOutbox(): OutboxEntry[] {
  return useSyncExternalStore(subscribe, load, () => NONE);
}

/* ── Sending ──────────────────────────────────────────────────────────── */

/** Worth trying again later: no signal (0), signed out for now (401 — the
 *  sets wait for the next sign-in), rate-limited (429) or a server hiccup.
 *  Any other 4xx (bad data, workout deleted) will never succeed. */
export const isRetryableSyncError = (error: unknown) =>
  error instanceof ApiError
    ? error.status === 0 ||
      error.status === 401 ||
      error.status === 429 ||
      error.status >= 500
    : true;

/**
 * Sets the active workout is sending right now. The syncer leaves these
 * alone, so one set never has two requests racing in the same tab.
 */
const inFlight = new Set<string>();
export const markInFlight = (clientId: string) => inFlight.add(clientId);
export const clearInFlight = (clientId: string) => inFlight.delete(clientId);

/** Whether this owner may send the entry. */
export const belongsTo = (entry: OutboxEntry, owner: string) =>
  entry.ownerId === owner || entry.ownerId === null;

export interface DrainResult {
  synced: OutboxEntry[];
  /** Rejected for good (e.g. the workout was discarded): removed. */
  dropped: OutboxEntry[];
}

let draining: Promise<DrainResult> | null = null;

/**
 * Sends this user's waiting sets, oldest first so set numbers stay in the
 * order they were lifted. Stops at the first network or server error and
 * leaves the rest for the next try; a set the server refuses outright is
 * dropped. Only one drain runs at a time.
 */
export function drainOutbox(options: {
  ownerId: string;
  send: (entry: OutboxEntry) => Promise<unknown>;
  isRetryable: (error: unknown) => boolean;
}): Promise<DrainResult> {
  if (draining) return draining;
  draining = (async () => {
    const result: DrainResult = { synced: [], dropped: [] };
    const queue = load()
      .filter((e) => belongsTo(e, options.ownerId) && !inFlight.has(e.clientId))
      .sort((a, b) => a.queuedAt - b.queuedAt);
    for (const entry of queue) {
      try {
        await options.send(entry);
        removeFromOutbox(entry.clientId);
        result.synced.push(entry);
      } catch (error) {
        if (options.isRetryable(error)) break;
        removeFromOutbox(entry.clientId);
        result.dropped.push(entry);
      }
    }
    return result;
  })().finally(() => {
    draining = null;
  });
  return draining;
}

/** Resolves once any drain in progress has finished (new sets go after). */
export async function outboxIdle() {
  await draining?.catch(() => undefined);
}

/** The request body for an entry (the fields the set route accepts). */
export const outboxBody = (entry: OutboxEntry) => ({
  clientId: entry.clientId,
  weightKg: entry.weightKg,
  reps: entry.reps,
  rpe: entry.rpe,
  notes: entry.notes,
});

/** For tests: forget the in-memory copy so the next read hits storage. */
export function resetOutboxForTests() {
  entries = null;
  inFlight.clear();
  draining = null;
}
