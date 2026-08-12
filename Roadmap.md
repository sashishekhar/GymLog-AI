# Development Roadmap

## Phase 0 — Planning

- [ ] Create repository
- [ ] Write documentation
- [ ] Finalize database entities
- [ ] Design folder structure

---

# Phase 1 — Project Setup

- [x] Initialize Next.js
- [x] Configure Tailwind
- [x] Configure Prisma
- [x] Configure PostgreSQL
- [x] Configure Authentication
- [x] Configure ESLint
- [x] Configure Prettier
- [x] Configure Husky

Milestone

✅ Development environment ready

---

# Phase 2 — Database

- [x] User
- [x] Exercise
- [x] Workout Template
- [x] Template Exercise
- [x] Workout Session
- [x] Workout Exercise
- [x] Workout Set
- [x] Food
- [x] Meal
- [x] Meal Item
- [x] Weight Log
- [x] Body Measurement

Milestone

✅ Database complete

---

# Phase 3 — Workout System

- [x] Workout template CRUD
- [x] Exercise CRUD
- [x] Start workout
- [x] Add sets
- [x] Edit sets
- [x] Finish workout
- [x] Workout history

Milestone

✅ Complete workout logging

---

# Phase 4 — Nutrition

- [x] Food database
- [x] Custom foods
- [x] Meals
- [x] Daily calories
- [x] Daily protein
- [x] Daily carbs
- [x] Daily fat

Milestone

✅ Nutrition tracking complete

---

# Phase 5 — Progress

- [x] Weight tracking
- [x] Body measurements
- [x] Charts
- [x] PR tracking

Milestone

✅ Progress tracking complete

---

# Phase 6 — Dashboard

- [x] Weekly summary
- [x] Workout streak
- [x] Latest workout
- [x] Nutrition summary
- [x] Progress cards

Milestone

✅ Dashboard complete

---

# Phase 7 — Analytics

- [x] Workout volume
- [x] Weekly analysis
- [x] Monthly analysis
- [x] Muscle frequency
- [x] Progress charts
- [x] Exercise trends

Milestone

✅ Analytics complete

---

# Phase 8 — AI

- [x] Weekly coach
- [x] Progressive overload suggestions
- [x] Plateau detection
- [x] Deload recommendations
- [x] Monthly progress summary
- [x] Next-workout recommendation
- [x] Per-user rate limiting + response cache on AI routes

Milestone

✅ AI coach complete

---

# Phase 9 — Production

- [x] Testing — 126 unit tests passing; integration/authz tests run in CI via `postgres:16` service + `TEST_DATABASE_URL`
- [x] Performance optimization — lazy-loaded recharts (progress page first-load JS 417→315 kB); bounded workout-session query
- [x] Error handling — structured `withApi` wrapper + Sentry capture on unhandled 500s (disabled-by-default via `SENTRY_DSN`)
- [x] Accessibility improvements — fixed systemic contrast fail (slate-600 `#475569` text → slate-400 `#94a3b8`, ~3.1:1→~6.9:1 on dark surfaces); added global `:focus-visible` ring and `prefers-reduced-motion` support (CSS media query + framer-motion `MotionConfig reducedMotion="user"`)
- [x] PWA support — manifest + service worker present, verified installable (fixed Clerk middleware intercepting /sw.js and /manifest)
- [ ] Deployment (Vercel)
- [x] Monitoring / observability — Sentry wired, activates only when `SENTRY_DSN` set
- [x] Backup strategy — runbook + `scripts/db-backup.mjs`; Neon PITR to enable in console

Milestone

🚀 MVP Released

---

# Future Versions

## v2

- Progress photos
- Barcode scanner
- AI food recognition
- Wearable integration
- Water tracking
- Sleep tracking

## v3

- Friends
- Shared workouts
- Challenges
- Coach accounts
- Trainer dashboard

## v4

- Full AI fitness assistant
- Personalized training plans
- Personalized nutrition planning
- Recovery scoring
- Predictive progress analytics
