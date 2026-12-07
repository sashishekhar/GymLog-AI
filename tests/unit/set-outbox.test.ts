import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { ApiError } from "@/lib/api";
import {
  addToOutbox,
  drainOutbox,
  isRetryableSyncError,
  markInFlight,
  MAX_AGE_MS,
  outboxEntries,
  removeFromOutbox,
  resetOutboxForTests,
  type OutboxEntry,
} from "@/lib/set-outbox";

const KEY = "gymlog:set-outbox:v1";
let store: Map<string, string>;

beforeEach(() => {
  store = new Map();
  vi.stubGlobal("window", {});
  vi.stubGlobal("localStorage", {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => store.set(k, v),
    removeItem: (k: string) => store.delete(k),
  });
  resetOutboxForTests();
});

afterEach(() => {
  vi.unstubAllGlobals();
});

let seq = 0;
const entry = (over: Partial<OutboxEntry> = {}): OutboxEntry => ({
  clientId: `c${++seq}`,
  ownerId: "user_a",
  sessionId: "s1",
  workoutExerciseId: "we1",
  weightKg: 60,
  reps: 8,
  queuedAt: Date.now() + seq,
  ...over,
});

const networkDown = new ApiError("offline", 0, "NETWORK");
const notFound = new ApiError("Not found", 404, "NOT_FOUND");

describe("outbox storage", () => {
  it("survives a reload (the app being closed)", () => {
    const a = entry();
    addToOutbox(a);
    resetOutboxForTests(); // forget memory, like a fresh app start
    expect(outboxEntries()).toEqual([a]);
  });

  it("removes confirmed sets and clears storage when empty", () => {
    const a = entry();
    addToOutbox(a);
    removeFromOutbox(a.clientId);
    expect(outboxEntries()).toEqual([]);
    expect(store.has(KEY)).toBe(false);
  });

  it("never stores the same set twice", () => {
    const a = entry();
    addToOutbox(a);
    addToOutbox({ ...a, reps: 10 });
    expect(outboxEntries()).toHaveLength(1);
    expect(outboxEntries()[0].reps).toBe(10);
  });

  it("ignores corrupt storage and drops month-old sets", () => {
    store.set(KEY, "{not json");
    expect(outboxEntries()).toEqual([]);

    resetOutboxForTests();
    const fresh = entry();
    const stale = entry({ queuedAt: Date.now() - MAX_AGE_MS - 1 });
    store.set(KEY, JSON.stringify([stale, fresh, { clientId: 3 }]));
    expect(outboxEntries()).toEqual([fresh]);
  });
});

describe("drainOutbox", () => {
  it("sends oldest first and removes what synced", async () => {
    const second = entry({ queuedAt: 200 });
    const first = entry({ queuedAt: 100 });
    addToOutbox(second);
    addToOutbox(first);
    const sent: string[] = [];
    const result = await drainOutbox({
      ownerId: "user_a",
      send: async (e) => void sent.push(e.clientId),
      isRetryable: isRetryableSyncError,
    });
    expect(sent).toEqual([first.clientId, second.clientId]);
    expect(result.synced).toHaveLength(2);
    expect(outboxEntries()).toEqual([]);
  });

  it("stops at a network error and keeps the rest for later", async () => {
    const a = entry();
    const b = entry();
    addToOutbox(a);
    addToOutbox(b);
    const send = vi.fn().mockRejectedValueOnce(networkDown);
    const result = await drainOutbox({
      ownerId: "user_a",
      send,
      isRetryable: isRetryableSyncError,
    });
    expect(send).toHaveBeenCalledTimes(1);
    expect(result).toEqual({ synced: [], dropped: [] });
    expect(outboxEntries()).toEqual([a, b]);
  });

  it("drops a set the server refuses for good, then carries on", async () => {
    const gone = entry();
    const ok = entry();
    addToOutbox(gone);
    addToOutbox(ok);
    const send = vi
      .fn()
      .mockRejectedValueOnce(notFound)
      .mockResolvedValueOnce({});
    const result = await drainOutbox({
      ownerId: "user_a",
      send,
      isRetryable: isRetryableSyncError,
    });
    expect(result.dropped).toEqual([gone]);
    expect(result.synced).toEqual([ok]);
    expect(outboxEntries()).toEqual([]);
  });

  it("only sends this account's sets (and ones with no known owner)", async () => {
    const mine = entry({ ownerId: "user_a" });
    const theirs = entry({ ownerId: "user_b" });
    const unknown = entry({ ownerId: null });
    [mine, theirs, unknown].forEach(addToOutbox);
    const send = vi.fn().mockResolvedValue({});
    await drainOutbox({
      ownerId: "user_a",
      send,
      isRetryable: isRetryableSyncError,
    });
    expect(send.mock.calls.map(([e]) => e.clientId)).toEqual([
      mine.clientId,
      unknown.clientId,
    ]);
    expect(outboxEntries()).toEqual([theirs]);
  });

  it("leaves sets the workout screen is already sending", async () => {
    const live = entry();
    addToOutbox(live);
    markInFlight(live.clientId);
    const send = vi.fn().mockResolvedValue({});
    await drainOutbox({
      ownerId: "user_a",
      send,
      isRetryable: isRetryableSyncError,
    });
    expect(send).not.toHaveBeenCalled();
    expect(outboxEntries()).toEqual([live]);
  });

  it("runs one drain at a time", async () => {
    addToOutbox(entry());
    let release!: () => void;
    const send = vi.fn(
      () => new Promise<void>((resolve) => (release = resolve)),
    );
    const options = {
      ownerId: "user_a",
      send,
      isRetryable: isRetryableSyncError,
    };
    const one = drainOutbox(options);
    const two = drainOutbox(options);
    expect(two).toBe(one);
    release();
    await one;
    expect(send).toHaveBeenCalledTimes(1);
  });
});

describe("isRetryableSyncError", () => {
  it("retries no signal, sign-in, rate limits and server errors", () => {
    for (const status of [0, 401, 429, 500, 503]) {
      expect(isRetryableSyncError(new ApiError("x", status))).toBe(true);
    }
    expect(isRetryableSyncError(new TypeError("fetch failed"))).toBe(true);
  });

  it("gives up on requests that can never succeed", () => {
    for (const status of [400, 403, 404]) {
      expect(isRetryableSyncError(new ApiError("x", status))).toBe(false);
    }
  });
});
