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

### 5. No integration tests in CI by default

**Files:** [tests/integration/](tests/integration/)

**Problem:** `authz.test.ts`, `unauth.test.ts`, and `workout-flow.test.ts` are written but `describe.skipIf(!process.env.TEST_DATABASE_URL)` — they only run when a test DB is configured. Unit tests (126) run everywhere.

**Action:** Provision `TEST_DATABASE_URL` in CI so the authz suite executes on every push.

### 6. No monitoring / error tracking

**Problem:** Failures are `console.error` only — no Sentry / observability. `withApi` centralizes API error mapping but there is no alerting or aggregation.

**Action:** Add an error tracker (e.g. Sentry) and basic request logging before launch.

### 7. No backup strategy

**Problem:** No documented DB backup / restore plan for the Neon instance.

**Action:** Configure Neon branch backups + a documented restore procedure.

### 8. PWA partially wired

**Files:** [src/app/manifest.ts](src/app/manifest.ts), [public/sw.js](public/sw.js), [src/components/common/sw-register.tsx](src/components/common/sw-register.tsx)

**Status:** Manifest + service worker + registrar exist. Verify offline behavior and icon assets before claiming full PWA support.

---

## Recommended priorities

1. Provision `TEST_DATABASE_URL` in CI so integration/authz tests run (#5) — cheapest way to keep the security fixes honest.
2. Add error tracking (Sentry) (#6) and a DB backup plan (#7) before any public deployment.
3. Verify PWA offline behavior (#8) and finalize `next.config.ts`.
4. Keep docs and this tracker synced as Phase 9 lands (#1).
