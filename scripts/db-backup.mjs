/**
 * Local Postgres dump for the GymLog AI Neon database.
 *
 * Produces a timestamped SQL dump using `pg_dump` against the same connection
 * Prisma uses for migrations (DIRECT_DATABASE_URL, falling back to DATABASE_URL).
 * This is a convenience manual backup; the authoritative backups are Neon's
 * automatic, point-in-time branch backups (see docs/BACKUP_RESTORE.md) — that
 * console setup is required regardless of this script.
 *
 * Usage:
 *   node scripts/db-backup.mjs                 # uses .env DIRECT_DATABASE_URL
 *   DIRECT_DATABASE_URL=postgres://... node scripts/db-backup.mjs
 *
 * Output: ./backups/gymlog-<YYYYMMDD-HHmmss>.sql  (gitignored via .gitignore)
 *
 * Requirements:
 *   - `pg_dump` on PATH (bundled with PostgreSQL; on Windows it's in the
 *     Postgres bin dir, e.g. C:\Program Files\PostgreSQL\17\bin). If missing,
 *     the script prints the install/download link and exits non-zero.
 *   - dotenv (already a devDependency, used by prisma.config.ts).
 */

import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { config } from "dotenv";

// Load .env (same resolution logic as prisma.config.ts).
config();
// Match prisma.config.ts datasource precedence.
const connectionString =
  process.env.DIRECT_DATABASE_URL ?? process.env.DATABASE_URL;

if (!connectionString) {
  console.error(
    "[db-backup] No DIRECT_DATABASE_URL or DATABASE_URL found in .env.",
  );
  process.exit(1);
}

const here = dirname(fileURLToPath(import.meta.url));
const outDir = resolve(here, "..", "backups");
if (!existsSync(outDir)) mkdirSync(outDir, { recursive: true });

const stamp = new Date().toISOString().replace(/[:T]/g, "").replace(/\..+/, ""); // YYYYMMDDHHmmss
const outFile = resolve(outDir, `gymlog-${stamp}.sql`);

// Locate pg_dump on PATH.
const probe = spawnSync("pg_dump", ["--version"], { encoding: "utf8" });
if (probe.error || probe.status !== 0) {
  console.error(
    "[db-backup] `pg_dump` not found on PATH.\n" +
      "  Install PostgreSQL (client tools) or add its bin dir to PATH.\n" +
      "  Windows: C:\\Program Files\\PostgreSQL\\<ver>\\bin\n" +
      "  Download: https://www.postgresql.org/download/\n" +
      "  (You can also use `npx pg_dump` from the `pg` package if available.)",
  );
  process.exit(2);
}

console.log(`[db-backup] Dumping to ${outFile}`);

// pg_dump needs the connection string explicitly when not using libpq env vars.
const dump = spawnSync(
  "pg_dump",
  [
    "--no-owner",
    "--no-privileges",
    "--format=plain",
    "--file",
    outFile,
    connectionString,
  ],
  { encoding: "utf8", env: { ...process.env, PGCONNECT_TIMEOUT: "15" } },
);

if (dump.error) {
  console.error("[db-backup] Failed to launch pg_dump:", dump.error.message);
  process.exit(3);
}

if (dump.status !== 0) {
  console.error(
    `[db-backup] pg_dump exited ${dump.status}.\n${dump.stderr ?? ""}`,
  );
  process.exit(dump.status || 4);
}

console.log("[db-backup] Done. Verify with: wc -l " + outFile);
