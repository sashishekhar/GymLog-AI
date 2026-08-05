# GymLog AI — Issue Tracker

A running list of issues found during code analysis, grouped by severity. See [ReadMe.md](ReadMe.md) for the project overview.

---

## 🔴 Security / Authorization

### 1. IDOR in `GET /api/workouts/sessions/[id]`

**File:** [route.ts](src/app/api/workouts/sessions/[id]/route.ts#L13)

**Problem:** This handler calls **no `getCurrentUser()` at all** and fetches the session by bare `id` with no `userId` filter. Any authenticated user can read *any* user's session (including exercise/set data) by guessing or leaking an ID. Every sibling route checks ownership — this one was missed. The `PATCH` in the same file does it correctly.

**Fix:** Add `getCurrentUser()` and filter the query by `userId: user.id`.

---

### 2. Cross-user template access in `POST /api/workouts/sessions`

**File:** [route.ts](src/app/api/workouts/sessions/route.ts#L61)

**Problem:** When starting a workout from a template, the template is fetched via `findUnique({ where: { id: templateId } })` **without a `userId` filter**, then its exercises are copied into the new session. A user can start a session from another user's template (and read its exercises) if they know the ID. The templates list route ([templates/route.ts](src/app/api/templates/route.ts)) filters correctly, so this is an inconsistency.

**Fix:** Filter the template lookup by `userId: user.id`.

---

### 3. No rate limiting / cost control on AI endpoints

**Files:** [ai/coach/](src/app/api/ai/coach/) (all 6 routes)

**Problem:** Six endpoints make paid Gemini calls on plain GETs. There's no throttling, no server-side caching (only the 5-min client `staleTime`), and no auth-scoped quota — a determined or buggy client can rack up LLM spend. Also no `AbortSignal.timeout` on the Gemini fetch ([ai.ts](src/lib/ai.ts#L97)), so a hung upstream call can leave a route hanging.

**Fix:** Add per-user rate limiting, an `AbortSignal.timeout()` on the Gemini fetch, and consider caching results.

---

## 🟠 Correctness / Data

### 4. Unbounded queries

**Files:** [analytics/overview/route.ts](src/app/api/analytics/overview/route.ts#L36), [plateaus/route.ts](src/app/api/ai/coach/plateaus/route.ts#L39), [deload/route.ts](src/app/api/ai/coach/deload/route.ts#L45), [monthly-summary/route.ts](src/app/api/ai/coach/monthly-summary/route.ts#L77)

**Problem:** `analytics/overview` loads *every session the user has ever logged* on every request to compute all-time stats; the `plateaus`, `deload`, and `monthly-summary` AI routes similarly pull all completed sessions with no `take`. Fine for a single-user MVP, will degrade over time.

**Fix:** Add `take` limits / date-bounded filters to all queries.

---

### 5. `monthly-summary` nutrition math skew

**File:** [route.ts](src/app/api/ai/coach/monthly-summary/route.ts#L120)

**Problem:** "Average daily calories/protein" divides totals by `mealDays.size` (days *with* meals), not days in the month — so skipping days *inflates* the reported daily average. Reporting skew.

**Fix:** Divide by the number of days in the month (or track non-logged days explicitly).

---

### 6. Hard-coded consistency score

**File:** [route.ts](src/app/api/ai/coach/monthly-summary/route.ts#L174)

**Problem:** `monthly-summary` computes `consistencyScore` as `sessions.length / 16` — an arbitrary 16-session denominator — while `weekly-analysis` delegates the same metric to the LLM. Two sources of truth for the same concept.

**Fix:** Derive consistency from actual data (e.g. % of training days attended) and share the logic across routes.

---

### 7. Non-deterministic seed data

**File:** [seed.ts](seed.ts#L317)

**Problem:** `seed.ts` uses `Math.random()` for session durations, so the "realistic" demo data is non-deterministic — makes reproducible analytics demos / tests harder.

**Fix:** Use a fixed pseudo-random generator or hardcoded durations.

---

## 🟡 AI Subsystem

### 8. `.env.example` missing Gemini variables

**File:** [.env.example](.env.example)

**Problem:** [ai.ts](src/lib/ai.ts#L78) requires `GEMINI_API_KEY`, and the nutrition page gates meal logging on `hasGeminiKey`, but the documented env file never mentions `GEMINI_API_KEY` / `GEMINI_MODEL`. New-dev onboarding gap.

**Fix:** Document both variables in `.env.example`.

---

### 9. Dated default model

**File:** [ai.ts](src/lib/ai.ts#L83)

**Problem:** Defaults to `gemini-1.5-flash`; current-generation flash models are notably better and support `responseSchema`, which would replace the JSON-recovery heuristics with schema-enforced output.

**Fix:** Bump the default model and consider `responseSchema` for structured output.

---

### 10. Duplicated helper code across AI routes

**Files:** [next-workout](src/app/api/ai/coach/next-workout/route.ts#L34), [progressive-overload](src/app/api/ai/coach/progressive-overload/route.ts#L30), [plateaus](src/app/api/ai/coach/plateaus/route.ts#L30), [deload](src/app/api/ai/coach/deload/route.ts#L26), [weekly-analysis](src/app/api/ai/coach/weekly-analysis/route.ts#L30), [monthly-summary](src/app/api/ai/coach/monthly-summary/route.ts#L52)

**Problem:** `toNumber` and `getSessionVolume` are copy-pasted across all six AI routes (and analytics).

**Fix:** Extract to a shared `src/lib/training.ts`.

---

## 🟡 Housekeeping / Project Health

### 11. Not a git repository

**Problem:** `gymlog-ai/` has `.gitignore`, `.husky`, and lint-staged pre-commit hooks configured — but no `.git` exists, so **Husky hooks and all version control are inert**. No history, no revert, no branches.

**Fix:** `git init` + initial commit.

---

### 12. Docs lag implementation

**Files:** [ReadMe.md](ReadMe.md), [SPEC.md](SPEC.md), [Roadmap.md](Roadmap.md)

**Problem:** ReadMe and SPEC list AI as "Future," and the roadmap shows Phase 8 unchecked — but six AI endpoints and a coaching page ship today. Also ReadMe.md has garbled/duplicated paste artifacts.

**Fix:** Update docs to reflect the current AI implementation; clean up ReadMe formatting.

---

### 13. Dead code & empty scaffolding

**Files:** [app-header.tsx](src/components/common/app-header.tsx), [src/features/](src/features/), [src/hooks/](src/hooks/), [src/types/](src/types/)

**Problem:** `app-header.tsx` is orphaned — nothing imports it (navigation is via `FloatingNav`). The `features/`, `hooks/`, and `types/` dirs contain only `.gitkeep`.

**Fix:** Remove orphaned components or wire them up; populate or drop the scaffold dirs.

---

### 14. Stray build artifacts in root

**Files:** `tailwindcss-25980.log`, `tsconfig.tsbuildinfo`, [next.config.ts](next.config.ts)

**Problem:** Debug log and TypeScript build-info files are sitting at the project root; `next.config.ts` is an empty placeholder (`{/* config options here */}`).

**Fix:** Delete the artifacts (and gitignore `*.tsbuildinfo` / `*.log`); finalize `next.config.ts`.

---

### 15. No tests, no monitoring

**Problem:** Phase 9 (testing, error tracking, backups) hasn't started; every failure is a `console.error` with no observability.

**Fix:** Add a test framework, error tracking (e.g. Sentry), and a backup strategy before production.

---

## Recommended priorities

1. Fix the two authz gaps (#1, #2) — small, high-value, real vulnerabilities.
2. `git init` + first commit — everything else builds on having version control.
3. Bump the Gemini model + document the env vars (#8, #9), and add `AbortSignal.timeout` to `callGemini` (#3).
4. Add `take` limits to the unbounded analytics/AI queries (#4).
5. Standardize on react-query — migrate the workouts/nutrition components to kill the dual data-fetching pattern.
