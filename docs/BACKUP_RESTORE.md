# Database Backup & Restore — Neon (Postgres)

The GymLog AI API runs on a Neon serverless Postgres instance. This document
covers both the **authoritative** backup (Neon-managed) and a **manual** local
dump you can run ad hoc.

> Pre-production checklist item #7. The Neon-side setup is **required** and must
> be done once in the Neon console — a script cannot configure it for you.

---

## 1. Neon instant restore (authoritative — point-in-time recovery)

Neon's point-in-time restore is now called **instant restore**. It is **always
available on root branches** (there is no global ON/OFF switch) and restores to
any point within the branch's **History window** (retention — default per plan;
free tier is short, paid tiers extend to 30+ days). Confirm two things once:

1. Open the Neon console → your **GymLog AI** project.
2. **Branches** → select your production branch (e.g. `main`):
   - It must be a **root** branch — instant restore only works on root branches,
     not child branches. If prod is a child, restore from the root instead, or
     promote the branch so it becomes a root.
   - Check its **History window** (in branch settings) is long enough for your
     recovery needs; raise it / upgrade the plan if you need older restores.
3. (Optional, recommended) Use **Time Travel Assist** to run read-only history
   queries and find the exact moment just before the data loss, so you don't
   over- or under-shoot the restore point.

> Note: Neon also keeps an automatic safety net — every restore creates a
> `{branch}_old_{timestamp}` backup branch of the pre-restore state, which you
> can roll back to. You do not need a manual snapshot first.

### Restore from Neon (console — instant restore)

1. Neon console → open the **branch** (e.g. `main`) → **Backup & Restore** page
   → **Restore from history**. (There is also **Restore from another branch** if
   you want to pull from a different root branch's history.)
2. Choose a **timestamp** (or LSN). Before confirming, use **Time Travel Assist**
   / **Schema Diff** to confirm you've targeted the right point.
3. Click **Restore**. The branch is **overwritten in place** to that point in
   time — _all databases on the branch are restored_, and an automatic
   `{branch}_old_{timestamp}` backup branch preserves the pre-restore state.
4. **Connection details do NOT change** — your `DATABASE_URL` /
   `DIRECT_DATABASE_URL` stay valid, and the app automatically re-establishes
   connections once the brief interruption ends. No redeploy or connection swap
   is required for an in-place restore.
5. Verify with a read query (e.g. `npx prisma studio`) before resuming writes.
6. If you restored too far, re-run instant restore selecting the
   `{branch}_old_{timestamp}` backup branch as the source.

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

- [ ] Production branch (`main`) is a **root** branch and instant restore is
      available on it (open its **Backup & Restore** page to confirm).
- [ ] Its **History window** is long enough for your recovery needs (raise it /
      upgrade the plan if not).
- [ ] At least one offsite copy (`backups/`) was taken post-seed.
- [ ] Restore procedure (§1 §3) was dry-run at least once — note that instant
      restore **overwrites in place** and auto-creates a `{branch}_old_*` safety
      branch, so a redeploy is not required.
