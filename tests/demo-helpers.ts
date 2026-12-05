import { db } from "@/lib/db";
import { deleteDemoPrincipal } from "@/lib/demo/principal";
import { hashDemoToken } from "@/lib/demo/token";

/**
 * Helpers for demo-mode integration tests. Test files must mock
 * `@clerk/nextjs/server` and `next/headers` themselves (vi.mock is per file)
 * — see tests/integration/demo-session.test.ts for the pattern — so the REAL
 * getCurrentUser() runs instead of the usual mocked one.
 */

export const APP_ORIGIN = "http://localhost";

/** withApi handlers need a context; these routes take no params. */
export const NO_PARAMS = {
  params: Promise.resolve({} as Record<string, string>),
};

export function demoRequest(
  path: string,
  init: { method?: string; origin?: string | null; body?: unknown } = {},
): Request {
  const headers: Record<string, string> = {};
  const origin = init.origin === undefined ? APP_ORIGIN : init.origin;
  if (origin) headers.origin = origin;
  if (init.body !== undefined) headers["content-type"] = "application/json";
  return new Request(`${APP_ORIGIN}${path}`, {
    method: init.method ?? "GET",
    headers,
    body: init.body === undefined ? undefined : JSON.stringify(init.body),
  });
}

/** Deletes demo sessions (by raw token or id) and their workspaces. */
export async function cleanupDemoSessions(refs: {
  tokens?: string[];
  sessionIds?: string[];
}) {
  const sessions = await db.demoSession.findMany({
    where: {
      OR: [
        { tokenHash: { in: (refs.tokens ?? []).map(hashDemoToken) } },
        { id: { in: refs.sessionIds ?? [] } },
      ],
    },
    select: { id: true, userId: true },
  });
  for (const session of sessions) {
    if (session.userId) {
      await db.$transaction((tx) => deleteDemoPrincipal(tx, session.userId!));
    }
  }
  await db.demoSession.deleteMany({
    where: { id: { in: sessions.map((s) => s.id) } },
  });
}
