# Database Backup & Restore — Neon (Postgres)

The GymLog AI API runs on a Neon serverless Postgres instance. This document
covers both the **authoritative** backup (Neon-managed) and a **manual** local
dump you can run ad hoc.

> Pre-production checklist item #7. The Neon-side setup is **required** and must
> be done once in the Neon console — a script cannot configure it for you.

---

## 1. Neon automatic backups (authoritative — do this first)

Neon provides **continuous, point-in-time recovery (PITR)** and daily logical
backups on every project. Enable/confirm it once:

1. Open the Neon console → your **GymLog AI** project.
2. **Project settings → Branches** — the `main` (production) branch keeps
   restore points automatically. Pin or protect the production branch so it
   can't be deleted accidentally.
3. **Project settings → Backup & recovery** (or **Recovery** in some plans):
   - Confirm **Point-in-time recovery** is **ON** (retention depends on plan;
     Scale/Pro keeps 7–30+ days; the free tier keeps recent restore points).
   - Note the **earliest restorable time** shown there.
4. (Optional, recommended) **Set a retention / paid plan** if you need restores
   older than the free-tier window.

### Restore from Neon (console)

1. Neon console → **Project → Recovery → Point-in-time restore** (or **Branches
   → <branch> → Restore**).
2. Pick a timestamp (or a restore-point/branch).
3. Neon creates a **new branch** from that point — it never overwrites in place,
   so the damage is contained.
4. Point the app at the restored branch by swapping `DATABASE_URL` /
   `DIRECT_DATABASE_URL` to the new branch's connection string, then redeploy.
5. Verify with a read query (e.g. `npx prisma studio`) before flipping
   production traffic back.

---

## 2. Manual local dump (supplement)

`scripts/db-backup.mjs` produces a timestamped plain-SQL dump using `pg_dump`
against the same connection Prisma uses for migrations
(`DIRECT_DATABASE_URL`, falling back to `DATABASE_URL`).

**Requirements**

- `pg_dump` on your `PATH` (bundled with PostgreSQL client tools). On Windows
  it lives in e.g. `C:\Program Files\PostgreSQL\17\bin`. The script exits with
  a clear message and a download link if it's missing.
- `dotenv` (already a devDependency).

**Run**

```bash
# uses .env DIRECT_DATABASE_URL / DATABASE_URL
node scripts/db-backup.mjs

# or override explicitly
DIRECT_DATABASE_URL=postgres://user:pass@host/db node scripts/db-backup.mjs
```

Output: `./backups/gymlog-<YYYYMMDDHHmmss>.sql` (gitignored).

> This is a _logical_ snapshot, not a substitute for PITR. Use it for quick
> offsite copies or pre-migration safety nets, not as the primary DR strategy.

---

## 3. Restore from a local dump

**3a. Into a fresh Neon branch (preferred — non-destructive)**

1. Create a new branch in the Neon console (or `neon branches create`).
2. Copy its connection string into `DIRECT_DATABASE_URL`.
3. Load the dump:
   ```bash
   psql "$DIRECT_DATABASE_URL" -f backups/gymlog-<stamp>.sql
   ```
4. Run `npx prisma migrate deploy` only if the dump did **not** include schema
   (our `--no-owner --no-privileges` plain dump _does_ include DDL, so skip
   migrate unless restoring into an empty schema).
5. Verify, then repoint the app and redeploy.

**3b. In place on the existing branch (destructive — last resort)**

1. **Snapshot first:** `node scripts/db-backup.mjs` (or a Neon restore point).
2. Drop + recreate, or truncate all tables, then:
   ```bash
   psql "$DIRECT_DATABASE_URL" -f backups/gymlog-<stamp>.sql
   ```
3. Re-run only if the schema needs it: `npx prisma migrate deploy`.

---

## 4. Connection strings

| Var                   | Used for                      |
| --------------------- | ----------------------------- |
| `DATABASE_URL`        | App runtime (Neon **pooled**) |
| `DIRECT_DATABASE_URL` | Migrations + `pg_dump`/psql   |

`pg_dump` and `psql` want a **direct** (non-pooled) connection — use
`DIRECT_DATABASE_URL`. The pooled URL (`:6543`/`?sslmode=require` pooler) can
stall long dumps.

---

## 5. Quick verification after any restore

```bash
npx prisma studio            # browse rows
node scripts/db-backup.mjs   # a successful dump implies a reachable, readable DB
curl -fsS https://<prod>/api/health || echo "no health route"  # app-level check
```

(If no `/api/health` route exists, use `npx prisma studio` or a read query.)

---

## 6. Pre-deploy reminder

Before any **public** deployment, confirm:

- [ ] Neon PITR is ON and a restore point exists for `main`.
- [ ] Production branch is protected/non-deletable.
- [ ] At least one offsite copy (`backups/`) was taken post-seed.
- [ ] Restore procedure (§1 or §3) was dry-run at least once.
