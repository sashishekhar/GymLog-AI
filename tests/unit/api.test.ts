import { afterEach, describe, expect, it, vi } from "vitest";
import { api, ApiError, getApiErrorMessage } from "@/lib/api";

/** Stubs global fetch to resolve with the given status + JSON body. */
function stubFetch(status: number, body: unknown) {
  vi.stubGlobal(
    "fetch",
    vi.fn(
      async () =>
        new Response(JSON.stringify(body), {
          status,
          headers: { "Content-Type": "application/json" },
        }),
    ),
  );
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("api", () => {
  it("returns parsed JSON for a successful GET", async () => {
    stubFetch(200, { ok: true });
    await expect(api.get<{ ok: boolean }>("/api/anything")).resolves.toEqual({
      ok: true,
    });
  });

  it("resolves `undefined` for an empty (204) body", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response(null, { status: 204 })),
    );
    await expect(api.del("/api/x")).resolves.toBeUndefined();
  });

  it("throws ApiError with the server's message, status, and code", async () => {
    stubFetch(404, { error: "Record not found", code: "NOT_FOUND" });
    const err = await api.get("/api/x").catch((e: unknown) => e);

    expect(err).toBeInstanceOf(ApiError);
    expect((err as ApiError).message).toBe("Record not found");
    expect((err as ApiError).status).toBe(404);
    expect((err as ApiError).code).toBe("NOT_FOUND");
  });

  it("carries the raw error body so structured payloads stay inspectable", async () => {
    // The meal POST returns a Zod flatten shape when validation fails.
    stubFetch(400, { error: { description: ["Too short"] } });
    const err = (await api
      .post("/api/nutrition/meals", {})
      .catch((e: unknown) => e)) as ApiError;

    expect(err.message).toBe("Request failed (400).");
    expect(err.body).toEqual({ error: { description: ["Too short"] } });
  });

  it("preserves explicit nulls in request bodies (set-clear contract)", async () => {
    stubFetch(200, {});
    await api.patch("/api/workouts/sets/1", { weightKg: null, reps: 0 });

    const [, init] = vi.mocked(globalThis.fetch).mock.calls[0];
    expect(init?.body).toBe(JSON.stringify({ weightKg: null, reps: 0 }));
    expect(init?.headers).toEqual({ "Content-Type": "application/json" });
  });

  it("sends no body/headers when the payload is undefined", async () => {
    stubFetch(201, { id: "s1" });
    await api.post("/api/workouts/sessions");

    const [, init] = vi.mocked(globalThis.fetch).mock.calls[0];
    expect(init?.body).toBeUndefined();
    expect(init?.headers).toBeUndefined();
  });

  it("wraps network-level failures as ApiError with status 0", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => {
        throw new TypeError("fetch failed");
      }),
    );
    const err = (await api.get("/api/x").catch((e: unknown) => e)) as ApiError;

    expect(err).toBeInstanceOf(ApiError);
    expect(err.status).toBe(0);
    expect(err.message).toBe("Network error — check your connection.");
  });
});

describe("getApiErrorMessage", () => {
  it("prefers a real server message over the caller's fallback", () => {
    const err = new ApiError("This item is in use and cannot be deleted", 409);
    expect(getApiErrorMessage(err, "fallback")).toBe(
      "This item is in use and cannot be deleted",
    );
  });

  it("uses the fallback for status-derived and unknown errors", () => {
    expect(
      getApiErrorMessage(new ApiError("Request failed (500).", 500), "fb"),
    ).toBe("fb");
    expect(getApiErrorMessage(new Error("boom"), "fb")).toBe("fb");
  });
});
