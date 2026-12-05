# Disposable demo mode

"Try live demo" lets a visitor (a recruiter, a hiring manager) use GymLog
without signing up. Each visitor gets a private, pre-filled workspace that
expires after an hour (or 20 idle minutes) and is then deleted automatically.

This document covers how it works, how to configure and deploy it, how to
verify it, and its known limits. The spec it implements is
`gymlog-disposable-demo-spec.md` (not tracked in git).

---

## 1. How it works

### The key design decision

**A demo workspace is a local `User` row with `isDemo = true`.** It has no
Clerk account (`externalId` is always null — enforced by a database CHECK
constraint). `getCurrentUser()` returns it for a valid demo session, so every
existing API route — all of which already scope their queries by `user.id` —
isolates demo data with no per-route changes, and deleting the row deletes
the workspace.

The alternative (adding a `workspaceId` column to all 14 user-owned tables and
rewriting ~120 queries) adds risk without adding isolation. Trade-off: the
`User` table now holds non-human rows, so any future "all users" query (admin
stats, emails) must filter `isDemo: false`.

### Who is the caller? (`src/lib/auth.ts`)

`getCurrentUser()` makes the one authorization decision in the app:

1. **Signed in with Clerk** → that account. Unchanged by demo mode, and it
   wins if a demo cookie is also present — a real account never sees or
   writes into a demo workspace because of a leftover cookie.
2. **Otherwise, a valid demo cookie** → that session's demo user.
3. **Neither** → 401 (`DEMO_EXPIRED` if a dead demo cookie was presented, so
   the client shows "your demo has ended").

A demo user has no Clerk id, so path 1 can never resolve to one.

### Session lifecycle (`src/lib/demo/`)

| Step                           | What happens                                                                                                                                                                                     |
| ------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Start (`POST /api/demo/start`) | Origin check → refuse signed-in users → reuse a live session if the browser has one → per-IP rate limit → global cap → create user + session + starter data in **one transaction** → set cookie. |
| Every API request              | Hash the cookie → look up the session → must be `ACTIVE`, before `expiresAt`, within the idle window, and linked to a demo user. Otherwise rejected and the cookie is cleared.                   |
| Activity                       | `lastActiveAt` is bumped at most once a minute, only by accepted requests. It never moves `expiresAt`. The banner's status poll doesn't count.                                                   |
| Reset (`POST /api/demo/reset`) | One transaction: lock the session row, create a fresh seeded workspace, point the session at it, delete the old one. Token and expiry unchanged.                                                 |
| End (`POST /api/demo/end`)     | Session revoked immediately; cookie cleared; cleanup scheduled.                                                                                                                                  |
| Expiry                         | Effective end = the earlier of `expiresAt` (60 min after start) and `lastActiveAt` + 20 min. Enforced on every request — no job has to run for access to stop.                                   |
| Cleanup                        | Deletes finished workspaces (see §3).                                                                                                                                                            |

### The token and cookie

- 32 bytes from `crypto.randomBytes` (256 bits), base64url. Only its SHA-256
  hash is stored (`DemoSession.tokenHash`). The raw token is never written to
  the database, logs, URLs or client-readable storage.
- Cookie `__Host-gymlog-demo` in production (`gymlog-demo` in dev):
  `HttpOnly`, `Secure`, `SameSite=Lax`, `Path=/`, `Max-Age` = session lifetime.
  The `__Host-` prefix makes the browser refuse it unless it is Secure,
  host-only and `Path=/`.

### Middleware (`src/middleware.ts`)

Middleware runs on the Edge and can't reach Postgres, so for a request with a
correctly-shaped demo cookie (and no Clerk session) it only:

- rejects cross-origin writes (`Origin` must match — CSRF defense in depth);
- applies the per-session write limit (`DEMO_WRITE_LIMIT_PER_MINUTE`);
- lets the request through to the route, where `getCurrentUser()` validates.

A forged cookie reaches only data-less page shells whose API calls all 401.
Requests without a demo cookie behave exactly as before.

### What a demo visitor can't do

- **Create share links** (template/routine) — 403 `DEMO_RESTRICTED`; buttons
  hidden. A link would outlive the workspace, and it would let anonymous
  visitors mint public URLs. Opening links others shared, and importing
  built-in programs, still work.
- **Unlimited AI** — see §2 (`DEMO_AI_*`).

### Starter data (`src/lib/demo/seed.ts`)

Deterministic, entirely invented, dated relative to session start: 3
templates (Push/Pull/Legs) using the public exercise library, an active weekly
routine, 9 completed workouts over 3 weeks with steady progression (so PRs,
charts, analytics and the coach have something to show), 6 weigh-ins, 2 body
measurements, a nutrition profile, 4 meals made of curated foods, and one
pinned form cue. `DEMO_SEED_COUNTS` is the contract the tests check.

---

## 2. Environment variables

Set these in **Vercel → Project → Settings → Environment Variables**
(Production; add to Preview too if you want demos on preview deployments).
A Vercel env change only applies to **new deployments** — redeploy after
changing one.

| Var                                                | Default     | Purpose                                                                                                                                                                         |
| -------------------------------------------------- | ----------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `DEMO_ENABLED`                                     | `false`     | Master switch. `false` hides nothing in the UI but every demo request is refused (and live demo cookies stop working). Use it as the kill switch.                               |
| `CRON_SECRET`                                      | —           | **Required for cleanup.** Random string, ≥16 chars (`openssl rand -hex 32`). Vercel Cron sends it as `Authorization: Bearer …`; without it the cleanup endpoint refuses to run. |
| `DEMO_MAX_LIFETIME_MINUTES`                        | `60`        | Absolute session lifetime.                                                                                                                                                      |
| `DEMO_INACTIVITY_MINUTES`                          | `20`        | Idle timeout.                                                                                                                                                                   |
| `DEMO_MAX_ACTIVE_SESSIONS`                         | `50`        | Global cap on live demos (enforced in Postgres).                                                                                                                                |
| `DEMO_CREATE_LIMIT` / `DEMO_CREATE_WINDOW_SECONDS` | `5` / `900` | New demos per IP per window.                                                                                                                                                    |
| `DEMO_AI_SESSION_LIMIT`                            | `15`        | Gemini-backed requests per demo session (whole lifetime).                                                                                                                       |
| `DEMO_AI_DAILY_LIMIT`                              | `200`       | Gemini-backed requests across **all** demo sessions per day — protects your own Gemini quota.                                                                                   |
| `DEMO_WRITE_LIMIT_PER_MINUTE`                      | `60`        | Writes per demo session per minute.                                                                                                                                             |
| `UPSTASH_REDIS_REST_URL` / `_TOKEN`                | —           | Already used by the app. **Required for demo mode in production**: demo creation and demo AI fail **closed** without it.                                                        |

An invalid value (e.g. `DEMO_INACTIVITY_MINUTES=abc`) disables demo mode and
logs `demo.config.invalid` — it never runs on a guessed configuration.

---

## 3. Cleanup and what is deleted

### Scheduling (Vercel Hobby)

Hobby crons run **at most once a day**, so cleanup has two triggers:

1. **Daily cron** — `vercel.json` schedules `GET /api/demo/cleanup` at 04:00
   UTC (Hobby may run it any time within that hour).
2. **Piggyback** — after every demo start (10 sessions) and every "End demo"
   (5 sessions), a cleanup batch runs after the response is sent (Next.js
   `after()`), so finished workspaces are usually deleted within minutes
   whenever demos are being used.

Manual run (uses `DATABASE_URL` from `.env` — i.e. production if that's what
it points at): `npm run demo:cleanup`.

On Vercel Pro you can tighten the cron to every 5 minutes
(`"schedule": "*/5 * * * *"`).

### The algorithm (`src/lib/demo/cleanup.ts`)

1. Mark `ACTIVE` sessions past their lifetime or idle limit `EXPIRED`.
2. Claim up to N `EXPIRED`/`REVOKED` uncleaned sessions with a 5-minute lease
   (`FOR UPDATE SKIP LOCKED`) — concurrent runs never claim the same session;
   a crashed run's lease just lapses.
3. Per session, one transaction: delete the workspace, mark the session
   cleaned. Failures are recorded (`lastCleanupError`, an error code only) and
   retried after the lease; after 8 failed attempts a session is reported as
   `stuck` in every run's log.
4. Prune cleaned session rows after 7 days; sweep orphaned demo users.

The workspace deleter (`deleteDemoPrincipal`) only ever deletes a user with
`isDemo = true` — handed any other id, it deletes nothing.

### What is and isn't deleted

**Deleted** (when cleanup runs after the session ends): the demo user and
everything it owns — workouts, exercises in them, sets, templates, routines,
custom exercises, exercise notes, meals and meal items, private foods,
meal-parser "estimate" foods, saved meals, weigh-ins, body measurements,
nutrition profile, injuries, deloads, excluded exercises.

**Not deleted:**

- The `DemoSession` row itself, kept for 7 days as a content-free tombstone
  (timestamps, status, attempt count; no token, no data), then pruned.
- Shared reference data a demo may have caused to exist: curated/USDA `Food`
  rows (real nutrition facts, shared by everyone, never edited), and the
  public exercise library (read-only).
- AI response cache entries in Upstash (keyed by the demo user id; expire on
  their own after 10 minutes) and rate-limit counters (expire with their
  window; the per-IP creation counter after 15 minutes).
- Vercel/Sentry logs: they contain internal session ids and counts only.

**Timing:** access ends the instant a session expires or is ended. Physical
deletion happens on the next cleanup run — usually minutes, at worst ~24 h on
Hobby if no one starts or ends a demo in between.

---

## 4. Deploying

1. **Apply the migration** (additive: one enum, one table, one column with a
   default, one CHECK constraint — no rewrite of existing tables):
   `npm run db:deploy` (uses `DIRECT_DATABASE_URL`).
2. **Make sure the public exercise library exists** in production (it does if
   the app is already in use). The seed falls back to private copies if a
   lifted exercise is missing, so this is quality, not correctness.
3. **Set env vars** (§2): `CRON_SECRET`, confirm `UPSTASH_*`, leave
   `DEMO_ENABLED=false` for now.
4. **Deploy** (merging to `main`). Confirm the cron appears under
   Vercel → Project → Settings → Cron Jobs.
5. **Verify normal sign-in still works** with your own account.
6. Set `DEMO_ENABLED=true` and **redeploy**.
7. Run the manual QA below.
8. Optionally trigger the cron once from the Vercel dashboard ("Run") and
   check the logs for `demo.cleanup.completed`.

**Rollback:** set `DEMO_ENABLED=false` and redeploy (all demo cookies stop
working at once), then `npm run demo:cleanup` to purge workspaces. The schema
change can stay; it's inert.

---

## 5. Manual QA (two concurrent visitors)

Use two separate browser profiles (or one normal + one private window), both
signed out.

1. **Start:** on `/`, click "Try live demo" in both. Each lands on a dashboard
   with sample data and a "Demo mode · 60 min left" strip.
2. **Isolation:** in A, log a weigh-in of 55.5 kg and rename a template to
   "Visitor A". In B, refresh: neither appears. In A, copy a workout's URL
   from the network tab (`/api/workouts/sessions/<id>`); open it in B → 404.
3. **Share links:** the Share buttons are absent on templates and routines.
4. **Reset (A):** "Reset demo" → confirm → dashboard returns to the sample
   data; the countdown did **not** go back to 60. B is unaffected.
5. **End (B):** "End demo" → back on `/`. Pressing Back and reloading the app
   shows "Your demo has ended" / redirects there.
6. **Expiry:** in a non-production environment, set
   `DEMO_INACTIVITY_MINUTES=2`, start a demo, wait 2+ minutes, click anything →
   "Your demo has ended".
7. **Your account:** sign in normally in a third window — your data is
   intact, no demo strip, Share works.
8. **Cleanup:** trigger the cron (or `npm run demo:cleanup`); the response /
   log shows `deleted` ≥ 1 for B's ended session.

---

## 6. Observability

Structured one-line JSON logs (Vercel → Logs, search `demo.`):
`demo.session.created|reused|rejected|ended`, `demo.create.rate_limited|at_capacity|failed`,
`demo.reset.completed|failed`, `demo.cleanup.completed` (with counts:
`expiredMarked, claimed, deleted, failed, pending, stuck, …`),
`demo.cleanup.failed|stuck`, `demo.anomaly`. Failures also go to Sentry when
`SENTRY_DSN` is set. Logs carry internal ids, counts and error codes only —
never tokens, cookies or anything a visitor typed.

---

## 7. Known limitations and risks

- **Deletion can lag ~24 h on Hobby** if nobody uses the demo after a session
  ends (access is still cut off at expiry). Upgrading to Pro allows a
  5-minute cron.
- **Rate limits depend on Upstash.** Demo creation and demo AI fail closed
  without it; the per-session write limit fails open (bounded by the session
  lifetime and the global cap).
- **Shared office IPs**: 5 new demos per IP per 15 min may be tight for a
  recruiting team on one network. Raise `DEMO_CREATE_LIMIT` if needed.
- **The global cap can overshoot by one or two** under simultaneous starts
  (count-then-insert). Harmless.
- **Visitors can type anything** into notes and names. The UI tells them not
  to enter personal data; it's deleted with the workspace.
- **Demo meal parsing sends text to Gemini** (and USDA lookups), as it does for
  real users — within the demo AI quotas.
- **`WorkoutSet.clientId` is globally unique** (pre-existing): a client-chosen
  id colliding with another user's returns a 409. Ids are random UUIDs, so
  this isn't practically exploitable, but it is a cross-tenant uniqueness
  constraint.

## 8. Costs

No new paid services. Per demo: ~200 rows written at start (deleted later),
a few Upstash commands per demo request (rate-limit windows — check your
Upstash plan's command allowance against expected demo traffic), Gemini calls
capped by `DEMO_AI_DAILY_LIMIT`. The daily cron
wakes the Neon compute once a day, which is negligible.

## 9. Tests

`npm test` with `TEST_DATABASE_URL` set (a disposable database — never
production):

- `tests/unit/demo-core.test.ts` — tokens, config, cookie flags, origin checks.
- `tests/unit/rate-limit.test.ts` — fail-closed limiter, demo AI quotas.
- `tests/unit/demo-write-limit.test.ts` — middleware write limit.
- `tests/unit/route-inventory.test.ts` — every API route resolves its caller
  through `getCurrentUser()` (or is an allowlisted exception).
- `tests/integration/demo-session.test.ts` — lifecycle, expiry, precedence,
  start/end/status routes, no token in logs.
- `tests/integration/demo-isolation.test.ts` — visitor ↔ visitor ↔ real
  account isolation through the real routes.
- `tests/integration/demo-reset.test.ts` — reset, including racing resets
  and a write racing a reset.
- `tests/integration/demo-cleanup.test.ts` — complete deletion, survivors,
  retry, idempotency, concurrent workers, the real-account guard, endpoint
  auth.
