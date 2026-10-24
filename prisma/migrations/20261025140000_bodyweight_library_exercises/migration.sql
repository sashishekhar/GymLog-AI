-- Public exercise library: no-equipment basics for the Home Bodyweight
-- program. Without them there was no squat or row you could do at home.
--
-- Guarded on the name, so re-running (or a library already seeded with
-- them) is a no-op. Keep in sync with scripts/seed-exercises.ts.

INSERT INTO "Exercise" (
  "id", "userId", "name", "category", "primaryMuscleGroup",
  "secondaryMuscles", "equipment", "force", "mechanic", "isPublic",
  "updatedAt"
)
SELECT
  v.id, NULL, v.name, 'BODYWEIGHT'::"ExerciseCategory", v.muscle,
  v.secondary, 'Bodyweight', v.force::"ExerciseForce",
  'COMPOUND'::"ExerciseMechanic", true, CURRENT_TIMESTAMP
FROM (VALUES
  ('public_bodyweight_squat', 'Bodyweight Squat', 'Quads',
    ARRAY['Glutes', 'Hamstrings']::TEXT[], 'PUSH'),
  ('public_bodyweight_lunge', 'Bodyweight Lunge', 'Quads',
    ARRAY['Glutes', 'Hamstrings']::TEXT[], 'PUSH'),
  ('public_inverted_row', 'Inverted Row', 'Back',
    ARRAY['Biceps', 'Shoulders']::TEXT[], 'PULL')
) AS v(id, name, muscle, secondary, force)
WHERE NOT EXISTS (
  SELECT 1 FROM "Exercise" e
  WHERE e."isPublic" = true AND e."userId" IS NULL AND e."name" = v.name
);
