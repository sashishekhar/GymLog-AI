/**
 * Vitest setup, runs before every test file.
 *
 * When a dedicated test database is configured, point the Prisma client
 * (`src/lib/db.ts` reads `process.env.DATABASE_URL` at module load) at it
 * so tests never touch the development database.
 */
if (process.env.TEST_DATABASE_URL) {
  process.env.DATABASE_URL = process.env.TEST_DATABASE_URL;
}
