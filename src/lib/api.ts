/**
 * Typed fetch client for the app's JSON API routes.
 *
 * Every request funnels through `api.*` so that:
 *  - Responses come back typed (pass the return type as the generic).
 *  - Non-2xx responses throw a typed `ApiError` carrying the HTTP status,
 *    the server's `error`/`code` fields, and the raw body — so routes that
 *    return structured error payloads (e.g. Zod flatten shapes from the
 *    meal POST) stay inspectable by the UI.
 *  - `null` values in request bodies are preserved (JSON.stringify keeps
 *    them), which the PATCH set route depends on to clear a field — an
 *    empty input must send explicit `null`, never a dropped `undefined`.
 */
export class ApiError extends Error {
  readonly status: number;
  readonly code?: string;
  /** Parsed JSON body of the error response (or `null` if unparseable). */
  readonly body: unknown;

  constructor(message: string, status: number, code?: string, body?: unknown) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.code = code;
    this.body = body;
  }
}

/**
 * Picks a human-readable error message for the UI: the server's own error
 * text when it sent real copy, otherwise the caller's friendlier fallback.
 *
 * Four cases are handled:
 *  - A structured Zod-flatten payload `{ error: { field: string[] } }` is
 *    rendered as "field: msg · field: msg" so a validation rejection (e.g.
 *    the set routes returning `{ reps: ["Number must be greater than 0"] }`)
 *    tells the user WHAT to fix instead of an opaque generic.
 *  - A genuine server copy string anywhere else is shown verbatim.
 *  - The status-derived generic ("Request failed (500).") — matched
 *    structurally, not by prefix — is dropped in favor of the caller's
 *    friendlier contextual message.
 *  - The network-failure error (status 0 / code NETWORK) is dropped in favor
 *    of the caller's contextual message so an offline save explains itself.
 */
export function getApiErrorMessage(error: unknown, fallback: string): string {
  if (error instanceof ApiError) {
    // Structured Zod-flatten fieldErrors, e.g. { error: { reps: [...] } }.
    const fieldErrors = error.body as {
      error?: Record<string, unknown>;
    } | null;
    if (
      fieldErrors &&
      typeof fieldErrors === "object" &&
      fieldErrors.error &&
      typeof fieldErrors.error === "object"
    ) {
      const messages = Object.entries(fieldErrors.error)
        .map(([field, value]) => {
          const text = Array.isArray(value) ? value.join(", ") : String(value);
          return text ? `${field}: ${text}` : "";
        })
        .filter(Boolean);
      if (messages.length > 0) {
        return messages.join(" · ");
      }
    }

    const message = error.message;
    const isGeneric = message === `Request failed (${error.status}).`;
    if (message && !isGeneric && error.code !== "NETWORK") {
      return message;
    }
  }
  return fallback;
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  let response: Response;
  try {
    response = await fetch(path, init);
  } catch {
    // fetch only rejects on network-level failures (offline, DNS, reset).
    throw new ApiError("Network error — check your connection.", 0, "NETWORK");
  }

  const text = await response.text();
  let body: unknown = null;
  if (text) {
    try {
      body = JSON.parse(text);
    } catch {
      // Non-JSON body (e.g. an HTML error page) — leave `body` null.
      body = null;
    }
  }

  if (!response.ok) {
    const errBody = (body ?? null) as { error?: unknown; code?: string } | null;
    let message = `Request failed (${response.status}).`;
    if (typeof errBody?.error === "string" && errBody.error.length > 0) {
      message = errBody.error;
    }
    // The visitor's demo session is over (expired, idle, ended in another
    // tab): leave for the "demo ended" page instead of showing a broken
    // screen. Full page load, so no demo data stays cached in this tab.
    if (
      response.status === 401 &&
      errBody?.code === "DEMO_EXPIRED" &&
      typeof window !== "undefined" &&
      window.location.pathname !== "/demo/ended"
    ) {
      window.location.assign("/demo/ended");
    }
    throw new ApiError(message, response.status, errBody?.code, body);
  }

  // Empty body (e.g. a DELETE returning 204) resolves to `undefined`.
  return (text ? body : undefined) as T;
}

function withJsonBody(method: string, body?: unknown): RequestInit {
  return {
    method,
    headers:
      body !== undefined ? { "Content-Type": "application/json" } : undefined,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  };
}

export const api = {
  get: <T>(path: string) => request<T>(path),
  post: <T>(path: string, body?: unknown) =>
    request<T>(path, withJsonBody("POST", body)),
  patch: <T>(path: string, body?: unknown) =>
    request<T>(path, withJsonBody("PATCH", body)),
  put: <T>(path: string, body?: unknown) =>
    request<T>(path, withJsonBody("PUT", body)),
  del: <T>(path: string, body?: unknown) =>
    request<T>(path, withJsonBody("DELETE", body)),
};
