# GymLog AI — Developer README

> A mobile-first, AI-assisted fitness tracker built as a production-grade Next.js application.
> This document is for engineers, maintainers, and contributors. For the non-technical
> product overview, see [`ReadmeForCustomer.md`](./ReadmeForCustomer.md).

---

## 1. What this is

GymLog AI is a full-stack web app where users log workouts, nutrition, and body
measurements, and receive AI-generated coaching (progressive-overload suggestions,
plateau detection, deload recommendations, weekly/monthly summaries, next-workout
recommendations) derived from their own history. The defining design goal is that
the product _remembers everything_ and turns that history into actionable coaching,
rather than being a passive log.

The codebase is intentionally small-surface and conventional: one Next.js app, one
Postgres database, one AI provider. There is no microservice split, no custom
backend framework — the API is the Next.js App Router.

---

## 2. Tech stack & why each piece was chosen

### Runtime & framework

- **Next.js 15 (App Router) + React 19 + TypeScript (strict)**
  Chosen over a separate SPA + API server because the app is a single cohesive
  product: server-rendered routes give fast first paint and good SEO on the
  marketing page, while Route Handlers give us a clean API surface in the same
  codebase with shared types and Zod schemas. App Router's nested layouts and
  per-route error boundaries keep the UI resilient. Turbopack is used for dev/build
  speed.
- **Turbopack** (`next dev --turbopack`, `next build --turbopack`) — faster
  incremental compilation than Webpack during development and CI builds.

### Styling / UI

- **Tailwind CSS 4** — utility-first, no bespoke design-token pipeline to maintain.
  The dark "glass" aesthetic is built from a small set of reusable primitives
  (`glass-card`, `glass-stat`, `glass-select`, `pill-badge`, `toast`, etc.) rather
  than a heavy component library.
- **Radix UI** — accessible primitives (dialogs, select, alert-dialog) with no
  opinionated styling, so we get keyboard support and ARIA for free while keeping
  the visual layer ours.
- **Framer Motion** — page/element transitions and the animated bottom nav pill.
  Wrapped in `MotionConfig reducedMotion="user"` so users with reduced-motion
  preferences are respected.
- **lucide-react** — icon set.
- **class-variance-authority + clsx + tailwind-merge** — the standard pattern for
  composable variant-based component classes.

### Data & persistence

- **PostgreSQL (Neon, serverless)** — managed, autoscaling, branchable database.
  Neon's pooled connection string is used at runtime; a direct connection string
  is used for Prisma migrations.
- **Prisma 7 ORM** over the **`@prisma/adapter-pg`** driver adapter.
  Rationale:
  - **No raw SQL anywhere** → SQL injection is structurally impossible; every
    query is parameterized by the generated client.
  - **Typed queries end-to-end** → a schema change that breaks a query fails at
    compile time, not in production.
  - **The pg adapter** (not the default Node driver) lets Prisma use Neon's
    connection pooler cleanly in a serverless/edge-adjacent environment.
  - A single Prisma client singleton (`src/lib/db.ts`) over the pooled
    `DATABASE_URL` avoids exhausting connections.

### Authentication & identity

- **Clerk** (`@clerk/nextjs`) for auth, sessions, and user management.
  Rationale: auth is the single most expensive thing to build _and_ secure
  correctly (MFA, social/login providers, session revocation, bot/credential
  stuffing defenses). Outsourcing it to Clerk let the project focus engineering
  effort on the fitness/AI domain. `clerkMiddleware` gates every non-public route;
  the local `User` row is created on first sign-in via `getCurrentUser()`.

### Validation & forms

- **Zod 4** schemas (`src/lib/schemas.ts`) are the single source of truth for
  request shapes and are shared between the API (server-side `safeParse`) and,
  where useful, the client. This eliminates a whole class of "client sent
  something unexpected" bugs.
- **React Hook Form + `@hookform/resolvers`** for form state, with Zod resolvers.

### Data fetching / caching (client)

- **TanStack Query v5** — server-state caching, invalidation, and request
  de-duplication. A single `QueryClient` is provided app-wide with
  `staleTime: 60s` and `refetchOnWindowFocus: false`. Shared `queryKeys`
  (`src/lib/query-keys.ts`) enforce a cache-invalidation invariant so, e.g.,
  finishing a workout refreshes both the session list and the dashboard agenda.

### AI

- **Google Gemini** (`GEMINI_API_KEY`, default model `gemini-2.5-flash`) via a
  thin REST wrapper (`src/lib/ai.ts`).
  Rationale: fast, cheap, multimodal-capable model with a simple REST API; no SDK
  lock-in. The wrapper:
  - validates the key is present before calling,
  - uses a 15s `AbortSignal.timeout` + one retry on 5xx/network errors,
  - parses Gemini's response envelope, recovers malformed JSON, and **Zod-validates
    the structured output** before it ever reaches the UI,
  - returns a safe, typed fallback on failure (never throws to the user).

### Rate limiting & caching (optional)

- **Upstash Redis** (`@upstash/ratelimit` + `@upstash/redis`) for per-user
  sliding-window rate limiting on the AI/meal routes and a short-TTL AI response
  cache.
  Rationale: serverless-friendly (HTTP-based, no open connection), free tier is
  enough for this traffic. **Both are fail-open by design** — if `UPSTASH_REDIS_*`
  are unset, the limiter/cache become no-ops so local dev and minimal deployments
  still run. This is a deliberate trade-off: availability over hard throttling when
  the dependency is absent.

### Charts

- **Recharts** — workout/weight/measurement charts. Lazy-loaded via `next/dynamic`
  (`ssr: false`) so it stays out of the initial JS bundle on `/progress`.

### Error monitoring

- **Sentry** (`@sentry/nextjs`) — **disabled by default**. It only initializes when
  `SENTRY_DSN` is set, so local dev and any environment without a DSN report
  nothing and cost $0. The free (hobby) tier permits one dashboard seat — the
  operator, not end users.

### Testing

- **Vitest** for unit tests and Postgres-backed integration tests.
- **MSW** (dev) for mocking at the network layer where needed.
- **Playwright** (dev) available for end-to-end scenarios.
- Integration tests (`tests/integration/`) cover authorization: IDOR attempts
  (foreign session/template/exercise access) are asserted to be rejected. They
  `skipIf(!process.env.TEST_DATABASE_URL)` so they run in CI (which provisions a
  Postgres service) but skip gracefully without one locally.

---

## 3. Project structure

```
gymlog-ai/
├── prisma/schema.prisma        # Data model (single source of truth)
├── src/
│   ├── app/                    # App Router: pages + Route Handlers (API)
│   │   ├── api/                # All backend endpoints (see §5)
│   │   ├── (error boundaries)  # error.tsx, global-error.tsx, not-found.tsx
│   │   ├── manifest.ts         # PWA manifest
│   │   └── layout.tsx          # Clerk + Theme + React Query providers
│   ├── components/             # Feature + UI-primitive components
│   │   ├── ui/                 # Reusable glass primitives
│   │   ├── navigation/         # Floating/Mobile nav, LandingGuard
│   │   ├── workouts/           # Session workspace, active session
│   │   ├── nutrition/          # Meal logging + daily overview
│   │   ├── progress/           # Weight/measurement logs, charts, PRs
│   │   ├── coaching/           # AI coach dashboard
│   │   ├── routines/           # Weekly routine manager
│   │   ├── exercises/          # Exercise library + selector
│   │   ├── analytics/          # Analytics overview
│   │   ├── dashboard/          # Dashboard overview
│   │   ├── landing/            # Public landing page
│   │   └── common/             # PWA service-worker registration
│   ├── lib/                    # Core logic (no React)
│   │   ├── auth.ts             # getCurrentUser() — Clerk id → local User
│   │   ├── db.ts               # Prisma singleton
│   │   ├── api-helpers.ts      # Error types + withApi() + Sentry capture
│   │   ├── schemas.ts          # Zod request schemas (shared)
│   │   ├── training.ts         # Volume/consistency math, set-update payloads
│   │   ├── ai.ts               # Gemini wrapper (timeout, retry, validate)
│   │   ├── ai-cache.ts         # Per-user Redis response cache (fail-open)
│   │   ├── rate-limit.ts       # Per-user sliding-window limiter (fail-open)
│   │   ├── exercise-ownership.ts # assertExercisesUsable() guard
│   │   ├── api.ts              # Typed fetch client (browser)
│   │   ├── query-keys.ts       # Shared React Query cache keys
│   │   └── streak.ts           # Streak computation
│   ├── middleware.ts           # Clerk auth gate
│   └── generated/prisma/       # Prisma client output (gitignored)
├── tests/integration/          # Authz + flow integration tests
├── public/sw.js                # PWA service worker
├── seed.ts                     # Demo-data seed script
├── instrumentation.ts          # Sentry registration (DSN-gated)
└── .env.example                # Documented env-var template
```

---

## 4. Architecture & key invariants

### Authentication & authorization

- **Authentication** is enforced at the edge by `clerkMiddleware`: every route
  except `/`, `/sign-in*`, `/sign-up*`, and static assets calls `auth.protect()`.
  Authenticated users hitting `/` are redirected to `/dashboard`.
- **Authorization (ownership) is enforced server-side in every Route Handler**,
  never implicitly. The pattern is:
  - `getCurrentUser()` resolves the Clerk `userId` to the local `User` and throws
    `UnauthorizedError` if unauthenticated.
  - Every data query is scoped with `where: { id, userId: user.id }` (or walks
    ownership through relations, e.g. a `WorkoutSet` → `WorkoutExercise` →
    `WorkoutSession.userId`).
  - A missing/foreign row returns **404**, never a 403 with a hint that the
    resource exists.
  - `assertExercisesUsable()` rejects cross-user `exerciseId`s in templates (only
    owned-or-public exercises are allowed), closing the one non-obvious IDOR
    vector.

### No SQL injection

All database access goes through the Prisma client — there is no string-built SQL
and no `prisma.$queryRaw` with interpolated input. Injection is structurally
impossible.

### No stored XSS

All dynamic user/AI content is rendered as React text nodes (auto-escaped). There
are **zero** `dangerouslySetInnerHTML` / `innerHTML` / `eval` sinks in the
codebase. AI responses are Zod-validated before use, and even then rendered as
text, never as HTML.

### Server authority on mutable state

- `WorkoutSet.order` is assigned **server-side** as `_max(order) + 1` and renumbered
  on delete, so clients cannot create gaps or collisions (which would trip the
  unique constraint and silently lose a set). A brief P2002 retry absorbs genuine
  concurrent double-logs.
- Template updates run in a transaction (delete-then-create) with server-side
  renumbering.
- The meal POST reconciles `Food` rows inside a transaction and handles `P2002`
  races when two near-simultaneous descriptions map to the same food.

### Cost & abuse controls (AI)

- Rate limiting is applied **before** any AI spend (check the limit, then call
  Gemini), keyed on the Clerk user id (IP fallback for anonymous).
- A short-TTL per-user response cache short-circuits repeated identical coaching
  requests.
- Both are **fail-open** when Upstash is unconfigured (see §2) — confirm Upstash
  env vars are present in production.

### Graceful degradation

- If Gemini is unavailable or returns malformed data, every AI route returns a
  safe fallback object instead of erroring the page.
- If `GEMINI_API_KEY` is absent, the nutrition UI disables meal logging with a
  clear message rather than failing mid-request.

---

## 5. API surface (Route Handlers)

All routes are JSON, authenticated (except as noted), and ownership-scoped.

| Area             | Route(s)                                                                                                | Notes                                                             |
| ---------------- | ------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------- |
| Workouts         | `GET/POST /api/workouts/sessions`                                                                       | List (user-scoped, `take:100`) / start from template              |
|                  | `GET/PATCH/DELETE /api/workouts/sessions/[id]`                                                          | Per-session ownership via `findFirst({where:{id,userId}})`        |
|                  | `GET /api/workouts/sessions/active`                                                                     | Current in-progress session                                       |
|                  | `GET/POST /api/workouts/sessions/[id]/exercises`                                                        | Exercises within a session                                        |
|                  | `GET /api/workouts/exercises/[id]/previous`                                                             | Prior-performance recall                                          |
|                  | `GET/POST /api/workouts/exercises/[id]/sets`                                                            | Set logging (server-assigned order)                               |
|                  | `GET/PATCH/DELETE /api/workouts/sets/[id]`                                                              | Ownership walked via session; renumbers siblings on delete        |
| Exercises        | `GET/POST /api/exercises`                                                                               | `scope` filter: own / public / all; POST scoped to `user.id`      |
| Templates        | `GET/POST /api/templates`, `GET/PATCH/DELETE /api/templates/[id]`                                       | `assertExercisesUsable()` on write                                |
| Routines         | `GET/POST /api/routines`, `GET/PATCH/DELETE /api/routines/[id]`                                         | Weekly routine manager                                            |
|                  | `GET/POST /api/routines/active`                                                                         | Activate / deactivate a routine (transactional un-flag + flag)    |
|                  | `GET /api/routines/today`                                                                               | Today's scheduled workout from the active routine                 |
| Nutrition        | `GET/POST /api/nutrition/meals`                                                                         | POST rate-limited → Gemini parse → transactional food reconcile   |
|                  | `GET/POST /api/nutrition/foods`                                                                         | Custom food library; dedupe by normalized name (`P2002` safe)     |
| Weight           | `GET/POST /api/weight`                                                                                  |                                                                   |
| Body measurement | `GET/POST /api/body-measurement`                                                                        |                                                                   |
| Progress         | `GET /api/progress/prs/[exerciseId]`                                                                    | Personal records for an exercise (max weight per rep count)       |
| Analytics        | `GET /api/analytics/overview`                                                                           | Date-bounded aggregates (`take:500` cap)                          |
|                  | `GET /api/analytics/volume`                                                                             | Weekly / monthly volume trends (`range` param: 7d/30d/90d/1y/all) |
|                  | `GET /api/analytics/muscle-groups`                                                                      | Muscle-group volume distribution with chart palette               |
|                  | `GET /api/analytics/prs`                                                                                | PR timeline with estimated 1RM (Epley formula)                    |
|                  | `GET /api/analytics/nutrition`                                                                          | Daily / weekly macro trends                                       |
|                  | `GET /api/analytics/body-composition`                                                                   | Weight + measurement history                                      |
|                  | `GET /api/analytics/consistency`                                                                        | Sessions/week, streaks, planned-vs-actual adherence               |
| Suggestions      | `POST /api/suggestions`                                                                                 | One-way customer feedback (rate-limited, no read endpoint)        |
| AI Coach         | `GET /api/ai/coach/{next-workout,progressive-overload,plateaus,weekly-analysis,monthly-summary,deload}` | Rate-limited, cache-aware, Zod-validated, fallback responses      |

All errors are normalized through `withApi()` → `apiError()` (JSON with a `code`
field, Prisma error codes mapped, optional Sentry capture).

---

## 6. Environment variables

Copy `.env.example` to `.env` and fill in. **Never commit real secrets** — `.env*`
is gitignored (only `.env.example` is tracked). For production, supply secrets via
your host's encrypted environment (e.g. Vercel project env), not a plaintext file.

| Var                                                           | Required?         | Purpose                                                |
| ------------------------------------------------------------- | ----------------- | ------------------------------------------------------ |
| `DATABASE_URL`                                                | Yes (runtime)     | Neon **pooled** Postgres connection string             |
| `DIRECT_DATABASE_URL`                                         | Yes (migrations)  | Neon **direct** connection string for `prisma migrate` |
| `TEST_DATABASE_URL`                                           | No                | Separate DB for integration tests; tests skip if unset |
| `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY`                           | Yes               | Clerk publishable key                                  |
| `CLERK_SECRET_KEY`                                            | Yes               | Clerk secret key                                       |
| `NEXT_PUBLIC_CLERK_SIGN_IN_URL` / `_SIGN_UP_URL` / `_AFTER_*` | Yes               | Clerk routing                                          |
| `GEMINI_API_KEY`                                              | Yes (AI features) | Google Gemini key                                      |
| `GEMINI_MODEL`                                                | No                | Override default `gemini-2.5-flash`                    |
| `UPSTASH_REDIS_REST_URL` / `_REST_TOKEN`                      | Recommended       | AI rate limiting + response cache (fail-open if unset) |
| `SEED_MIGRATION_ENABLED`                                      | Dev only          | Demo seed-user data migration; auto-disabled in prod   |
| `SENTRY_DSN`                                                  | Optional          | Enables error monitoring (off when unset)              |
| `SENTRY_*` sample rates                                       | Optional          | Tune free-tier event volume                            |

---

## 7. Getting started (local dev)

Prerequisites: Node 20+, a Neon Postgres project, a Clerk application, a Gemini
API key.

```bash
# 1. Install dependencies (also runs `prisma generate` via postinstall)
npm install

# 2. Configure environment
cp .env.example .env
#    edit .env: DATABASE_URL, DIRECT_DATABASE_URL, Clerk keys, GEMINI_API_KEY
#    (UPSTASH_* optional but recommended; SENTRY_DSN optional)

# 3. Create the schema on your database
npm run db:push          # quick sync, or:
npm run db:migrate       # create a migration (preferred for versioned history)

# 4. (Optional) seed realistic demo data for the AI features
npm run db:seed

# 5. Run the dev server
npm run dev              # http://localhost:3000
```

### Common scripts

| Script                                         | What it does                     |
| ---------------------------------------------- | -------------------------------- |
| `npm run dev`                                  | Next dev server with Turbopack   |
| `npm run build`                                | Production build (Turbopack)     |
| `npm run start`                                | Serve the production build       |
| `npm run typecheck`                            | `tsc --noEmit` (strict)          |
| `npm run lint`                                 | ESLint                           |
| `npm run format` / `format:check`              | Prettier write / check           |
| `npm run test`                                 | Vitest (unit + integration*)     |
| `npm run test:integration`                     | Integration tests only           |
| `npm run db:generate`                          | Regenerate Prisma client         |
| `npm run db:push` / `db:migrate` / `db:deploy` | Schema sync / migrate / apply    |
| `npm run db:studio`                            | Prisma Studio GUI                |
| `npm run db:seed`                              | Populate demo data via `seed.ts` |

\*Integration tests need `TEST_DATABASE_URL`; they skip automatically otherwise.

---

## 8. Testing & CI expectations

- `npm run typecheck` → must be clean (strict TS).
- `npm run test` → unit tests run everywhere; integration tests run when
  `TEST_DATABASE_URL` is set (CI provisions a Postgres service).
- `npm run build` → must succeed; all routes compile.
- Husky + lint-staged run Prettier/ESLint on commit.

A healthy local run looks like: typecheck clean, 130+ tests passing, build green.

---

## 9. Deployment

Target platform: **Vercel** (natural fit for Next.js; the App Router, middleware,
and edge-compatible pieces deploy without changes).

1. Connect the repo to a Vercel project.
2. Set **all** required env vars (see §6) in the Vercel project environment —
   especially `DATABASE_URL`, `DIRECT_DATABASE_URL`, Clerk keys, and
   `GEMINI_API_KEY`. Add `UPSTASH_*` for rate limiting/caching and `SENTRY_DSN`
   for monitoring.
3. Run `npm run db:deploy` (or let your migration step apply) against production
   Postgres before the first deploy that needs the schema.
4. Deploy. The PWA manifest (`/manifest.webmanifest`) and service worker
   (`/sw.js`) are served as static assets and excluded from Clerk auth by the
   middleware matcher.

### Security posture (summary)

- AuthN at the edge; authZ (ownership) enforced in every handler.
- No raw SQL; Prisma-parameterized everywhere.
- No XSS sinks; all dynamic text is escaped by React.
- AI routes: rate-limited, cached, validated, fail-safe.
- Sentry off unless `SENTRY_DSN` is set.

### Recommended hardening before public launch

- **Rotate and remove any plaintext secrets** from local `.env` files; use the
  host's secret store. (Local `.env` files containing live credentials should be
  treated as compromised and rotated.)
- Add HTTP security headers (`X-Frame-Options`, `X-Content-Type-Options`,
  `Referrer-Policy`, a baseline CSP) in `next.config.ts`.
- Confirm `UPSTASH_*` env vars are present in production so rate limiting/caching
  are active (they are fail-open when absent).

---

## 10. Contributing

- Keep Zod schemas in `src/lib/schemas.ts` as the single source of truth for
  request shapes.
- Enforce ownership in any new Route Handler (`userId: user.id` or relation walk);
  never trust a client-supplied id for scoping.
- Add/extend integration tests under `tests/integration/` for any new
  authorization-sensitive behavior.
- Run typecheck + lint + tests before opening a PR.

---

## 11. Further reading

- `ReadmeForCustomer.md` — non-technical product overview.
- `SPEC.md` — product spec.
- `Roadmap.md` — phased delivery plan.
- `UIUXGuide.md` — design conventions.
- `issues.md` — current issue tracker / known items.
- `prisma/schema.prisma` — authoritative data model.
