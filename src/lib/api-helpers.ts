import { NextResponse } from "next/server";

/**
 * Application error carrying an HTTP status. Route handlers throw these
 * directly; `withApi` maps them to consistent JSON responses so callers
 * never see raw `Error.message` leaking as a 500.
 */
export class AppError extends Error {
  readonly status: number;
  readonly code?: string;

  constructor(message: string, status = 500, code?: string) {
    super(message);
    this.name = "AppError";
    this.status = status;
    this.code = code;
  }
}

export class UnauthorizedError extends AppError {
  constructor(message = "Authentication required") {
    super(message, 401, "UNAUTHENTICATED");
    this.name = "UnauthorizedError";
  }
}

/**
 * The request carried a demo cookie, but its session is missing, expired,
 * revoked or idle too long. A 401 like any unauthenticated request; the
 * distinct code lets the client show "your demo has ended" instead of a
 * sign-in prompt. Deliberately says nothing about WHY (no session details).
 */
export class DemoExpiredError extends AppError {
  constructor(message = "Your demo session has ended.") {
    super(message, 401, "DEMO_EXPIRED");
    this.name = "DemoExpiredError";
  }
}

export class ForbiddenError extends AppError {
  constructor(message = "Not allowed", code = "FORBIDDEN") {
    super(message, 403, code);
    this.name = "ForbiddenError";
  }
}

export class NotFoundError extends AppError {
  constructor(message = "Not found") {
    super(message, 404, "NOT_FOUND");
    this.name = "NotFoundError";
  }
}

export class ValidationError extends AppError {
  constructor(message = "Validation failed", code = "VALIDATION_ERROR") {
    super(message, 400, code);
    this.name = "ValidationError";
  }
}

export class ConflictError extends AppError {
  constructor(message = "This item is in use and cannot be deleted") {
    super(message, 409, "CONFLICT");
    this.name = "ConflictError";
  }
}

interface ErrorLike {
  code?: string;
}

/** Prisma P2002: a unique constraint rejected the write. */
export function isUniqueViolation(error: unknown): boolean {
  return (error as ErrorLike | null)?.code === "P2002";
}

/**
 * Maps a thrown value to a consistent JSON error response.
 * Handles `AppError` subclasses and common Prisma error codes.
 */
export function apiError(error: unknown): NextResponse {
  if (error instanceof AppError) {
    return NextResponse.json(
      { error: error.message, code: error.code },
      { status: error.status },
    );
  }

  const code = (error as ErrorLike)?.code;

  switch (code) {
    // Unique constraint — the row already exists (often a concurrent request
    // won). Used to share P2003's "in use and cannot be deleted" text, which
    // was nonsense for a create.
    case "P2002":
      return NextResponse.json(
        { error: "This already exists. Refresh and try again.", code },
        { status: 409 },
      );
    case "P2003": // foreign key constraint — the row is referenced elsewhere
      return NextResponse.json(
        { error: "This item is in use and cannot be deleted", code },
        { status: 409 },
      );
    case "P2025": // record not found
      return NextResponse.json(
        { error: "Record not found", code },
        { status: 404 },
      );
    default:
      break;
  }

  // Capture unhandled server errors to Sentry only when a DSN is configured,
  // so local/dev stays free and reports nothing. AppError subclasses are
  // expected (validation/auth), so only the default 500 path reaches here.
  if (process.env.SENTRY_DSN) {
    import("@sentry/nextjs")
      .then((Sentry) => Sentry.captureException(error))
      .catch(() => {});
  }

  console.error("[API Error]", error);
  return NextResponse.json({ error: "Internal Server Error" }, { status: 500 });
}

type ApiContext = { params: Promise<Record<string, string>> };

type ApiHandler = (
  request: Request,
  context: ApiContext,
) => Promise<NextResponse>;

/**
 * Wraps a route handler so thrown errors are normalized to JSON responses.
 * Handlers stay free of try/catch and just throw typed errors.
 */
export function withApi(handler: ApiHandler): ApiHandler {
  return async (request, context) => {
    try {
      return await handler(request, context);
    } catch (error) {
      return apiError(error);
    }
  };
}
