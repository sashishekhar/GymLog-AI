/**
 * Structured demo-mode events (one JSON line each, searchable in Vercel logs).
 *
 * Fields are restricted to primitives on purpose, and callers pass only
 * internal ids, counts and reason codes — never tokens, cookie values,
 * emails or anything the visitor typed.
 */
export type DemoEvent =
  | "demo.session.created"
  | "demo.session.reused"
  | "demo.session.rejected"
  | "demo.session.ended"
  | "demo.create.rate_limited"
  | "demo.create.at_capacity"
  | "demo.create.failed"
  | "demo.reset.completed"
  | "demo.reset.failed"
  | "demo.cleanup.completed"
  | "demo.cleanup.failed"
  | "demo.cleanup.stuck"
  | "demo.anomaly";

type Field = string | number | boolean | null;

const ERROR_EVENTS = new Set<DemoEvent>([
  "demo.anomaly",
  "demo.create.failed",
  "demo.reset.failed",
  "demo.cleanup.failed",
  "demo.cleanup.stuck",
]);

export function logDemo(
  event: DemoEvent,
  fields: Record<string, Field> = {},
): void {
  const line = JSON.stringify({
    event,
    ...fields,
    at: new Date().toISOString(),
  });
  if (ERROR_EVENTS.has(event)) {
    console.error(line);
  } else {
    console.info(line);
  }
}
