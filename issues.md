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

### Full-app audit — 2026-10-09

- **#16 IDOR: add any exercise to a workout** — `POST /api/workouts/sessions/[id]/exercises` didn't check the exercise; another user's private exercise could be added and was echoed back. Now own-or-public only; position is server-assigned.
- **#17 IDOR: foreign templates in routines** — routine days accepted any `templateId`, and "today's workout" then returned that template's exercises. Now validated on create/update, and `routines/today` refuses templates the user doesn't own.
- **#18 Unlimited AI via meal edits** — `PATCH /api/nutrition/meals` with a new description called Gemini with no rate limit. Now shares the meal-parse limit.
- **#19 Service worker cached signed-in pages** — per-user HTML (with Clerk session state) was cached and served offline to whoever used the device next. Now only the public landing page and hashed `/_next/static` assets are cached; cache bumped to v3 so old copies are deleted.
- **#20 Routines page crash / streak ignored rest days** — the dashboard and the Routines page shared the `["routines"]` query key with different payloads (object vs list), and the dashboard read `.days` off the `{ activeRoutine }` envelope. New `activeRoutine` key; correct shape.
- **#21 Saving notes erased a workout's finish time** — every session PATCH reset `completedAt`/`pausedAt`. Timestamps now change only with the status; finishing records the duration (was always empty); re-finishing doesn't move the date.
- **#22 Two live workouts possible** — the server now refuses to start one while another is in progress.
- **#23 Browser errors never reached Sentry** — `sentry.client.config.ts` is ignored by Turbopack and read a server-only variable. Moved to `src/instrumentation-client.ts` using `NEXT_PUBLIC_SENTRY_DSN`; removed the `[SENTRY-DIAG]` boot log.
- **#24 Missing input limits** — negative/huge weights, unbounded reps/distances, unlimited text lengths, unparseable meal times, duplicate routine weekdays, month `2026-13`. All bounded; assisted (negative) set weights still allowed but count as 0 volume (they used to subtract).
- **#25 PR breakdown counted warm-ups and canceled workouts** — now working sets of non-canceled workouts only.
- **#26 Duplicate exercise names on create** — same rule as clone/rename now.
- **#27 Weigh-ins and measurements couldn't be deleted** — DELETE routes + delete buttons (with confirm).

### Open — recommendations (not changed)

- **Content-Security-Policy header** — not set. Worth adding, but it must allow Clerk, Vercel Analytics and Sentry origins; add it with a report-only rollout first.
- **Account deletion / Clerk webhook** — deleting a Clerk user leaves their GymLog data behind, and email changes in Clerk aren't synced. Add a `user.deleted`/`user.updated` webhook (and an in-app "delete my data").
- **Foods POST rewrites history** — saving a food with an existing name updates that row in place, which changes the numbers of past meals that use it. No screen calls it today; if one is added, version the row instead.
- **Pause time isn't tracked** — workout duration is wall-clock from start (capped at 6 h).
