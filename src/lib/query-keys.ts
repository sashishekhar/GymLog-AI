/**
 * Centralized React Query keys.
 *
 * Every query in the app routes through this module so a mutation in one
 * component can reliably invalidate the data another component displays.
 * Each logical resource has exactly ONE key, shared by every consumer:
 *
 * - `sessions`      — dashboard streak/activity + workouts history list
 * - `session(id)`   — a single session's live detail (the active panel);
 *                     set-level mutations invalidate ONLY this key so they
 *                     don't refetch the whole history timeline
 * - `meals(date)`   — nutrition page list + dashboard daily totals
 * - `foods`         — nutrition page custom-food library (meals POST
 *                     reconciles food rows as a side effect, so it must
 *                     invalidate this too)
 * - `weight`        — dashboard latest weight + progress weight log
 * - `routineToday`  — dashboard "Today's Workout" agenda + routines page
 * - `templates`     — workouts workspace + routines day selector
 * - `exercises`     — workouts workspace + exercise selector
 *
 * The pre-Phase-4 code split these across `["dash", ...]`,
 * `["routines-today"]` and `["weightLogs"]`, so a routine edit invalidated
 * a key the dashboard never subscribed to — Today's Workout stayed stale.
 * Unifying the keys makes that class of bug structurally impossible.
 */
export const queryKeys = {
  exercises: ["exercises"] as const,
  templates: ["templates"] as const,
  sessions: ["sessions"] as const,
  session: (id: string) => ["sessions", id] as const,
  /** The single active session (IN_PROGRESS or PAUSED) shown on
   *  /workouts/active. Set-level mutations in ActiveWorkoutSession invalidate
   *  BOTH this key and session(id) (via the refreshKey prop) so the page's
   *  live copy stays in step with the detail cache. */
  activeSession: ["sessions", "active"] as const,
  routines: ["routines"] as const,
  /** The ACTIVE routine's days (dashboard streak). Under the routines prefix
   *  so routine mutations invalidate it, but its own key: it used to share
   *  ["routines"] with the routines LIST, and whichever page loaded first
   *  fed the other the wrong shape (crashing the Routines page). */
  activeRoutine: ["routines", "active"] as const,
  routineToday: ["routineToday"] as const,
  meals: (date: string) => ["meals", date] as const,
  foods: ["foods"] as const,
  /** Active injury profile (routines page, active workout warnings). */
  injuries: ["injuries"] as const,
  /** Current and upcoming deload weeks. */
  deloads: ["deloads"] as const,
  /** Step-by-step text for every exercise demo (a lazily loaded chunk). */
  demoSteps: ["demoSteps"] as const,
  /** The Programs page "never include" exercise list (on the account). */
  excludedExercises: ["excludedExercises"] as const,
  /** The user's saved "regular meals" (composer chips + autocomplete). */
  savedMeals: ["savedMeals"] as const,
  weight: ["weight"] as const,
  /** Daily calorie / macro targets — they follow the latest weigh-in, so
   *  weight mutations invalidate this too. */
  nutritionTargets: ["nutritionTargets"] as const,
  /** Analytics aggregates sessions, meals, weight and measurements. Any
   *  mutation that changes those must invalidate `analytics.all` — the prefix
   *  matches every analytics query (each range/timezone variant included).
   *  Invalidating only `overview` used to leave the Analytics page stale. */
  analytics: {
    all: ["analytics"] as const,
    overview: ["analytics", "overview"] as const,
    volume: ["analytics", "volume"] as const,
    muscleGroups: ["analytics", "muscle-groups"] as const,
    prs: ["analytics", "prs"] as const,
    nutrition: ["analytics", "nutrition"] as const,
    bodyComposition: ["analytics", "body-composition"] as const,
    consistency: ["analytics", "consistency"] as const,
  },
  /** Phase 5: previous-performance lookup for the active workout UI. */
  previousPerformance: (exerciseId: string) =>
    ["previousPerformance", exerciseId] as const,
  /** The user's pinned form cue for an exercise (shown in the active workout,
   *  carried over by Clone). */
  exerciseNote: (exerciseId: string) => ["exerciseNote", exerciseId] as const,
  /** The preview behind a /share/<code> link. */
  sharedTemplate: (code: string) => ["sharedTemplate", code] as const,
  /** The preview behind a /share/routine/<code> link. */
  sharedRoutine: (code: string) => ["sharedRoutine", code] as const,
  /** A template's / routine's link state in the share dialog. */
  shareState: (kind: string, id: string | undefined) =>
    ["shareState", kind, id] as const,
  /** Daily AI analysis for completed workouts. */
  dailyAnalysis: (date: string) => ["dailyAnalysis", date] as const,
} as const;
