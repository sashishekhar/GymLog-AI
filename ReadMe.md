# GymLog AI

A mobile-first fitness tracking application focused on helping users progressively improve their training through structured workout logging, nutrition tracking, body measurements, and AI-powered coaching insights.

> **Current Status:** MVP — feature-complete through AI coaching (Phases 0–8), pre-production hardening in progress (Phase 9).

---

Most fitness apps focus on tracking.

GymLog AI focuses on helping users **improve**.

The application remembers every workout, tracks progression automatically, analyzes training volume, monitors nutrition, and provides intelligent coaching based on historical data — it should feel like a coach that remembers everything.

## Core Features

### 🏋️ Workout Tracking

- Workout templates (create / edit / duplicate / delete)
- Start / pause / resume / finish sessions
- Exercise & set logging (weight, reps, notes)
- Previous-performance recall per exercise
- Personal records (PRs)
- Workout history & total volume

### 🍗 Nutrition

- Food database + custom foods
- Meals (breakfast / lunch / dinner / snacks)
- Daily calories, protein, carbs, fats
- AI-powered meal description parsing

### 📈 Progress

- Weight tracking
- Body measurements (chest, waist, arms, thigh, shoulders)
- Progress charts
- Personal-record tracking
- Progress photos (future)

### 🤖 AI Coach

Six Gemini-backed endpoints, surfaced through the `/coaching` page:

- Weekly analysis
- Progressive-overload suggestions
- Plateau detection
- Deload-week recommendations
- Monthly progress summary
- Next-workout recommendation

AI routes are protected by per-user sliding-window rate limiting (`@upstash/ratelimit`) and a short-TTL response cache, both optional and fail-open when `UPSTASH_REDIS_*` are unset.

## Tech Stack

**Frontend**

- Next.js 15 (App Router, Turbopack)
- React 19
- TypeScript (strict)
- Tailwind CSS 4
- Radix UI + custom glass components
- TanStack Query
- Recharts

**Backend**

- Next.js Route Handlers
- Prisma ORM (PostgreSQL)
- PostgreSQL (Neon)

**Authentication**

- Clerk

**Validation & Forms**

- Zod
- React Hook Form

**AI**

- Google Gemini (`GEMINI_API_KEY`, default `gemini-2.5-flash`)

**Rate limiting / Cache**

- Upstash Redis (optional)

**Charts**

- Recharts

**Deployment**

- Vercel

## Project Goals

- Mobile-first, fast, minimal UI
- Strong, easily-extensible backend architecture
- AI-ready

## Development Principles

- Feature-first organization
- Production-quality code
- Small reusable components
- Strict TypeScript
- No duplicated logic
- Scalable database design

## Getting Started

```bash
npm install
cp .env.example .env   # fill in DATABASE_URL, Clerk keys, GEMINI_API_KEY
npm run db:push        # or db:migrate
npm run dev
```

Useful scripts: `db:seed` (demo data), `test` (vitest), `typecheck` (`tsc --noEmit`), `lint`.

See [SPEC.md](SPEC.md) for the product spec, [Roadmap.md](Roadmap.md) for the phased plan, [UIUXGuide.md](UIUXGuide.md) for design conventions, and [issues.md](issues.md) for the current issue tracker.
