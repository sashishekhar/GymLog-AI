import { vi } from "vitest";
import { db } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";
import { UnauthorizedError } from "@/lib/api-helpers";

/**
 * Test-data helpers for integration tests. These run against the real
 * Postgres pointed at by TEST_DATABASE_URL (see tests/setup.ts).
 *
 * Integration test files MUST `vi.mock("@/lib/auth", () => ({ getCurrentUser: vi.fn() }))`
 * at the top BEFORE importing these, so Clerk never loads in test processes.
 */

export interface TestUser {
  id: string;
  email: string;
  externalId: string | null;
}

export async function createTestUser(overrides?: {
  email?: string;
  name?: string;
}): Promise<TestUser> {
  return db.user.create({
    data: {
      externalId: `test-clerk-${crypto.randomUUID()}`,
      email: overrides?.email ?? `test-${crypto.randomUUID()}@gymlog.test`,
      name: overrides?.name ?? "Test User",
    },
    select: { id: true, email: true, externalId: true },
  });
}

/**
 * Deletes a test user. All their data cascades (schema onDelete: Cascade).
 */
export async function cleanupTestUser(userId: string) {
  await db.user.deleteMany({ where: { id: userId } });
}

/**
 * Makes `getCurrentUser` (mocked by the test file) resolve to the given user.
 * Route handlers only read scalar fields (id, email, ...), so a plain
 * `{ id }` is enough — avoid demanding an index signature so the Prisma
 * `TestUser` type satisfies the parameter.
 */
export function mockAuthUser(user: { id: string }) {
  vi.mocked(getCurrentUser).mockResolvedValue(user as never);
}

/**
 * Makes `getCurrentUser` throw — simulates an unauthenticated request.
 */
export function mockUnauthenticated() {
  vi.mocked(getCurrentUser).mockRejectedValue(new UnauthorizedError());
}

/** Resets all mock state between tests. */
export function resetAuthMocks() {
  vi.mocked(getCurrentUser).mockReset();
}
