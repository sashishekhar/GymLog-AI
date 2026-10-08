# GymLog AI — Issue Tracker

A running list of issues, grouped by severity. See [ReadMe.md](ReadMe.md) for the project overview.

Last reviewed: 2026-08-12. Health signals at review time: `tsc --noEmit` clean, 126 unit tests passing, `next build` succeeds (34 pages / 30 API routes).

---

## ✅ Resolved (were open, now fixed)

- **#1 IDOR in `GET /api/workouts/sessions/[id]`** — handler now calls `getCurrentUser()` and filters by `userId: user.id`; returns 404 on foreign sessions. Covered by an integration test.
- **#2 Cross-user template access** — template lookups are now ownership-scoped; foreign template / exercise refs are rejected (400) and never persisted. Covered by integration tests.
- **#3 No rate limiting / `AbortSignal.timeout` on AI endpoints** — added `src/lib/rate-limit.ts` (per-user sliding-window via Upstash, fail-open) and `src/lib/ai-cache.ts` (short-TTL response cache), wired into all six coach routes. `callGemini` now uses `AbortSignal.timeout`, one retry on 5xx/network, and fail-open caching.
- **#4 Unbounded queries** — `analytics/overview` is date-bounded (`oneYearAgo`, `take: 500`); `monthly-summary`, `plateaus`, `deload` use month-windowed `completedAt` filters.
- **#5 Monthly-summary nutrition math skew** — averages divide by `daysInPeriod` (full month, or elapsed days for the current month) instead of meal-logged days, so sparse tracking no longer inflates the daily average.
- **#6 Hard-coded consistency score** — replaced with shared `computeConsistencyScore(trainingDays, daysInPeriod)` (share of days with ≥1 session), used consistently across routes.
- **#7 Non-deterministic seed data** — resolved in current `seed.ts`.
- **#8 `.env.example` missing Gemini variables** — now documents `GEMINI_API_KEY` / `GEMINI_MODEL`.
- **#9 Dated default model** — default bumped to `gemini-2.5-flash`.
- **#10 Duplicated helpers across AI routes** — extracted to `src/lib/training.ts` (`toNumber`, `getSessionVolume`, `computeConsistencyScore`), imported by all six routes.
- **#11 Not a git repository** — repository initialized; on `main`, in sync with `origin/main`.
- **#12 Day boundaries used the server's clock** — the meal list, today's routine, daily/weekly/monthly AI summaries now bucket by the user's calendar (client sends `?tz=`; helpers in `src/lib/user-time.ts`). On a UTC host an Indian user's "day" used to run 05:30 → 05:29.
- **#13 First sign-in race** — parallel first requests each tried to create the user; the losers got a 409. `getCurrentUser` now returns the winning row.
- **#14 Misleading duplicate-write error** — P2002 now says "This already exists" instead of "in use and cannot be deleted" (kept for P2003).
- **#15 Scratch scripts committed** — `scripts/_kill.cjs`, `_pg.cjs`, `_pg2.cjs`, `_proc.cjs` removed (still in git history). `scripts/check-upstash.mjs` kept as a documented diagnostic.

---

## 🔴 Still open — Security / Authorization

None currently known. Authorization is enforced via `getCurrentUser()` + `userId` filters across all data routes, and integration tests lock in the IDOR/template fixes.

---

## 🟠 Still open — Housekeeping / Project Health

### 1. Docs still partially lag implementation

**Files:** [Roadmap.md](Roadmap.md), [ReadMe.md](ReadMe.md)

**Status:** ReadMe and Roadmap updated 2026-08-12 to reflect shipped AI features, but the Phase 9 sub-checklist and this tracker should be kept in sync as production work proceeds.

**Action:** Keep docs current as Phase 9 items land.

### 2. Dead code & orphaned component

**Files:** [src/components/common/app-header.tsx](src/components/common/app-header.tsx) (removed 2026-08-12), `src/features/*`, `src/hooks/`, `src/types/` (`.gitkeep`-only dirs, removed 2026-08-12).

**Status:** Orphaned component and empty scaffold dirs removed during hygiene pass. No remaining dead code of this kind known.

### 3. Stray build artifacts

**Files:** `tailwindcss-25980.log`, `tsconfig.tsbuildinfo`

**Status:** Removed 2026-08-12; both patterns already covered by `.gitignore` (`tailwindcss-*.log`, `*.tsbuildinfo`).

### 4. Scratch / probe files

**Files:** `cache_probe.ts`, `rl_probe.mjs`, `rl_probe_clerk.mjs`, `scripts/check-upstash.mjs`

**Status:** Ad-hoc dev probes (untracked). Safe to delete or keep out of version control.

---

## 🟡 Still open — Pre-production gaps (Phase 9)

### 5. No integration tests in CI by default — ✅ RESOLVED

**Files:** [tests/integration/](tests/integration/), [.github/workflows/ci.yml](.github/workflows/ci.yml)

**Status:** `.github/workflows/ci.yml` provisions a `postgres:16` service and sets `TEST_DATABASE_URL`, so `authz.test.ts`, `unauth.test.ts`, and `workout-flow.test.ts` now run on every push (the `describe.skipIf(!process.env.TEST_DATABASE_URL)` guard passes in CI). Unit tests (126) still run everywhere.

### 6. No monitoring / error tracking — ✅ RESOLVED

**Files:** [instrumentation.ts](instrumentation.ts), [sentry.server.config.ts](sentry.server.config.ts), [sentry.edge.config.ts](sentry.edge.config.ts), [src/lib/api-helpers.ts](src/lib/api-helpers.ts)

**Status:** Sentry (`@sentry/nextjs`) integrated with a **disabled-by-default** pattern — it only initializes when `SENTRY_DSN` is set, so local/dev stays free and reports nothing. `instrumentation.ts` wires server + edge runtimes; `apiError()` in `api-helpers.ts` captures unhandled 500s via `Sentry.captureException`. Free (hobby) tier: one dashboard seat = the operator, not app users; ~5k events/month. Documented `SENTRY_DSN` and sample-rate knobs in `.env.example`.

### 7. No backup strategy — ✅ RESOLVED (docs + script; console setup required)

**Files:** [docs/BACKUP_RESTORE.md](docs/BACKUP_RESTORE.md), [scripts/db-backup.mjs](scripts/db-backup.mjs), [.gitignore](.gitignore)

**Status:** Added a restore runbook and a `pg_dump`-based local backup script. The runbook documents Neon's **authoritative** point-in-time branch backups (must be enabled once in the Neon console — Project settings → Backup & recovery → PITR ON), plus a manual `node scripts/db-backup.mjs` dump (uses `DIRECT_DATABASE_URL`, output to gitignored `backups/`). Restore procedures for both console and local dumps are included, with a pre-deploy checklist. Script verified: fails gracefully (exit 2) with install guidance when `pg_dump` is absent.

**Action for operator (one-time, required before public deploy):** confirm the production branch is a root branch with instant restore available and a sufficient **History window** (open its **Backup & Restore** page). Neon auto-creates a `{branch}_old_{timestamp}` safety branch on every restore.

### 8. PWA partially wired — ✅ RESOLVED

**Files:** [src/app/manifest.ts](src/app/manifest.ts), [public/sw.js](public/sw.js), [src/components/common/sw-register.tsx](src/components/common/sw-register.tsx), [src/middleware.ts](src/middleware.ts)

**Status:** Verified live against a production build. Found and fixed two install-blocking bugs:

- **Middleware intercepted `/sw.js` and `/manifest.webmanifest`** — Clerk's matcher wasn't excluding `.webmanifest`/`.js` extensions, so `auth.protect()` redirected signed-out requests to a Clerk dev-browser route → both returned 404. Fixed the matcher to exclude static assets (incl. `webmanifest`, `js`, `ico`, `txt`, `xml`) while still gating `/api/(.*)`. Now both serve `200` with correct content types and no Clerk headers.
- **Service worker precache batch aborted** — `STATIC_ASSETS` included `/dashboard`, which is auth-gated (redirects/404 when signed out); `cache.addAll` rejects the whole install on any non-2xx. Removed `/dashboard` from the precache list.

Post-fix verification: manifest valid JSON (3 icons, `start_url:/dashboard`, `display:standalone`), `sw.js` valid JS served as `application/javascript`, all precache targets + icons return `200`. PWA is installable; offline page fallback works via the SW's network-first navigation handler.

### 9. Performance optimization — ✅ RESOLVED (initial pass)

**Files:** [src/components/progress/WeightLog.tsx](src/components/progress/WeightLog.tsx), [src/components/progress/BodyMeasurementLog.tsx](src/components/progress/BodyMeasurementLog.tsx), [src/app/api/workouts/sessions/route.ts](src/app/api/workouts/sessions/route.ts)

**Audit findings (build + code scan):** Prisma is a correct global singleton over the **pooled** `DATABASE_URL` (good for serverless); schema FK/hot-filter columns are indexed; TanStack Query has `staleTime: 60s` + `refetchOnWindowFocus: false`; no `<img>`/raw-font regressions. Real issue found: `recharts` was statically imported into `/progress`, making it **417 kB First Load JS** (vs ~250–290 kB elsewhere on a 246 kB shared floor). The `/api/workouts/sessions` GET was also unbounded.

**Fixes:**

- Lazy-loaded both charts via `next/dynamic` (`ssr: false`, skeleton fallback) → `/progress` First Load JS **417 → 315 kB (−24%)**, recharts now a separate on-demand chunk.
- Added `take: 100` to the sessions GET as cheap pagination insurance.

Remaining (non-blocking, optional): the 246 kB shared baseline is mostly Clerk/Next/framer-motion fixed cost — could be chipped at via route-level code-splitting or dropping framer-motion, but no user-visible win expected.

---

## Recommended priorities

1. ✅ Integration/authz tests run in CI (#5) — keep `TEST_DATABASE_URL` provisioned.
2. ✅ Error tracking via Sentry (#6) done; set `SENTRY_DSN` in prod env to activate.
3. ✅ DB backup/restore runbook + script added (#7); confirm prod-branch instant restore + History window in console before deploy.
4. ✅ PWA verified and fixed (#8); installable with correct manifest/sw/icons.
5. ✅ Performance pass (#9): lazy-loaded recharts, bounded sessions query.
6. ✅ Accessibility pass (#10): fixed systemic contrast fail (slate-600 `#475569` visible text → slate-400 `#94a3b8` across ~14 components, ~3.1:1→~6.9:1 on dark surfaces; `placeholder:text` left exempt); added global `:focus-visible` lime ring and `prefers-reduced-motion` support (CSS media query + framer-motion `MotionConfig reducedMotion="user"`). Toast `aria-live`, labeled icon buttons, single `<h1>`/`<main>` per route already verified good.
7. Keep docs and this tracker synced as Phase 9 lands.
