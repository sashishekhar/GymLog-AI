-- Public exercise library: muscle mapping.
--
-- Every public exercise was seeded with secondaryMuscles = '{}', so a bench
-- press credited nothing to the triceps and a deadlift nothing to the
-- hamstrings, and the analytics muscle-balance view under-counted every
-- helper muscle. Rowing Machine was filed under the pseudo-muscle "Cardio",
-- giving no credit to the back at all.
--
-- Only public, ownerless rows are touched; user-created exercises are left
-- alone. Each UPDATE is guarded on the current value so re-running is a no-op.
-- Keep in sync with SECONDARY_MUSCLES in scripts/seed-exercises.ts.

UPDATE "Exercise"
SET "primaryMuscleGroup" = 'Back'
WHERE "isPublic" = true AND "userId" IS NULL
  AND "name" = 'Rowing Machine' AND "primaryMuscleGroup" = 'Cardio';

UPDATE "Exercise" SET "secondaryMuscles" = ARRAY['Triceps', 'Shoulders']::TEXT[]
WHERE "isPublic" = true AND "userId" IS NULL AND "name" = 'Bench Press'
  AND "secondaryMuscles" = '{}';

UPDATE "Exercise" SET "secondaryMuscles" = ARRAY['Shoulders', 'Triceps']::TEXT[]
WHERE "isPublic" = true AND "userId" IS NULL AND "name" = 'Incline Bench Press'
  AND "secondaryMuscles" = '{}';

UPDATE "Exercise" SET "secondaryMuscles" = ARRAY['Triceps', 'Shoulders']::TEXT[]
WHERE "isPublic" = true AND "userId" IS NULL AND "name" = 'Decline Bench Press'
  AND "secondaryMuscles" = '{}';

UPDATE "Exercise" SET "secondaryMuscles" = ARRAY['Triceps', 'Shoulders']::TEXT[]
WHERE "isPublic" = true AND "userId" IS NULL AND "name" = 'Dumbbell Bench Press'
  AND "secondaryMuscles" = '{}';

UPDATE "Exercise" SET "secondaryMuscles" = ARRAY['Shoulders', 'Triceps']::TEXT[]
WHERE "isPublic" = true AND "userId" IS NULL AND "name" = 'Incline Dumbbell Press'
  AND "secondaryMuscles" = '{}';

UPDATE "Exercise" SET "secondaryMuscles" = ARRAY['Shoulders']::TEXT[]
WHERE "isPublic" = true AND "userId" IS NULL AND "name" = 'Dumbbell Fly'
  AND "secondaryMuscles" = '{}';

UPDATE "Exercise" SET "secondaryMuscles" = ARRAY['Shoulders']::TEXT[]
WHERE "isPublic" = true AND "userId" IS NULL AND "name" = 'Cable Fly'
  AND "secondaryMuscles" = '{}';

UPDATE "Exercise" SET "secondaryMuscles" = ARRAY['Triceps', 'Shoulders', 'Core']::TEXT[]
WHERE "isPublic" = true AND "userId" IS NULL AND "name" = 'Push-ups'
  AND "secondaryMuscles" = '{}';

UPDATE "Exercise" SET "secondaryMuscles" = ARRAY['Triceps', 'Shoulders']::TEXT[]
WHERE "isPublic" = true AND "userId" IS NULL AND "name" = 'Chest Dip'
  AND "secondaryMuscles" = '{}';

UPDATE "Exercise" SET "secondaryMuscles" = ARRAY['Hamstrings', 'Glutes', 'Quads', 'Core']::TEXT[]
WHERE "isPublic" = true AND "userId" IS NULL AND "name" = 'Deadlift'
  AND "secondaryMuscles" = '{}';

UPDATE "Exercise" SET "secondaryMuscles" = ARRAY['Biceps', 'Shoulders']::TEXT[]
WHERE "isPublic" = true AND "userId" IS NULL AND "name" = 'Barbell Row'
  AND "secondaryMuscles" = '{}';

UPDATE "Exercise" SET "secondaryMuscles" = ARRAY['Biceps', 'Shoulders']::TEXT[]
WHERE "isPublic" = true AND "userId" IS NULL AND "name" = 'Pendlay Row'
  AND "secondaryMuscles" = '{}';

UPDATE "Exercise" SET "secondaryMuscles" = ARRAY['Biceps', 'Shoulders']::TEXT[]
WHERE "isPublic" = true AND "userId" IS NULL AND "name" = 'T-Bar Row'
  AND "secondaryMuscles" = '{}';

UPDATE "Exercise" SET "secondaryMuscles" = ARRAY['Biceps', 'Shoulders']::TEXT[]
WHERE "isPublic" = true AND "userId" IS NULL AND "name" = 'Seated Cable Row'
  AND "secondaryMuscles" = '{}';

UPDATE "Exercise" SET "secondaryMuscles" = ARRAY['Biceps']::TEXT[]
WHERE "isPublic" = true AND "userId" IS NULL AND "name" = 'Lat Pulldown'
  AND "secondaryMuscles" = '{}';

UPDATE "Exercise" SET "secondaryMuscles" = ARRAY['Biceps']::TEXT[]
WHERE "isPublic" = true AND "userId" IS NULL AND "name" = 'Pull-ups'
  AND "secondaryMuscles" = '{}';

UPDATE "Exercise" SET "secondaryMuscles" = ARRAY['Biceps']::TEXT[]
WHERE "isPublic" = true AND "userId" IS NULL AND "name" = 'Chin-ups'
  AND "secondaryMuscles" = '{}';

UPDATE "Exercise" SET "secondaryMuscles" = ARRAY['Biceps', 'Shoulders']::TEXT[]
WHERE "isPublic" = true AND "userId" IS NULL AND "name" = 'Dumbbell Row'
  AND "secondaryMuscles" = '{}';

UPDATE "Exercise" SET "secondaryMuscles" = ARRAY['Shoulders']::TEXT[]
WHERE "isPublic" = true AND "userId" IS NULL AND "name" = 'Face Pull'
  AND "secondaryMuscles" = '{}';

UPDATE "Exercise" SET "secondaryMuscles" = ARRAY['Triceps', 'Core']::TEXT[]
WHERE "isPublic" = true AND "userId" IS NULL AND "name" = 'Overhead Press'
  AND "secondaryMuscles" = '{}';

UPDATE "Exercise" SET "secondaryMuscles" = ARRAY['Triceps']::TEXT[]
WHERE "isPublic" = true AND "userId" IS NULL AND "name" = 'Seated Dumbbell Press'
  AND "secondaryMuscles" = '{}';

UPDATE "Exercise" SET "secondaryMuscles" = ARRAY['Triceps']::TEXT[]
WHERE "isPublic" = true AND "userId" IS NULL AND "name" = 'Arnold Press'
  AND "secondaryMuscles" = '{}';

UPDATE "Exercise" SET "secondaryMuscles" = ARRAY['Back']::TEXT[]
WHERE "isPublic" = true AND "userId" IS NULL AND "name" = 'Reverse Fly'
  AND "secondaryMuscles" = '{}';

UPDATE "Exercise" SET "secondaryMuscles" = ARRAY['Back']::TEXT[]
WHERE "isPublic" = true AND "userId" IS NULL AND "name" = 'Face Pull (Shoulders)'
  AND "secondaryMuscles" = '{}';

UPDATE "Exercise" SET "secondaryMuscles" = ARRAY['Back']::TEXT[]
WHERE "isPublic" = true AND "userId" IS NULL AND "name" = 'Shrug'
  AND "secondaryMuscles" = '{}';

UPDATE "Exercise" SET "secondaryMuscles" = ARRAY['Biceps']::TEXT[]
WHERE "isPublic" = true AND "userId" IS NULL AND "name" = 'Upright Row'
  AND "secondaryMuscles" = '{}';

UPDATE "Exercise" SET "secondaryMuscles" = ARRAY['Triceps']::TEXT[]
WHERE "isPublic" = true AND "userId" IS NULL AND "name" = 'Pike Push-ups'
  AND "secondaryMuscles" = '{}';

UPDATE "Exercise" SET "secondaryMuscles" = ARRAY['Glutes', 'Hamstrings', 'Core']::TEXT[]
WHERE "isPublic" = true AND "userId" IS NULL AND "name" = 'Squat'
  AND "secondaryMuscles" = '{}';

UPDATE "Exercise" SET "secondaryMuscles" = ARRAY['Glutes', 'Core']::TEXT[]
WHERE "isPublic" = true AND "userId" IS NULL AND "name" = 'Front Squat'
  AND "secondaryMuscles" = '{}';

UPDATE "Exercise" SET "secondaryMuscles" = ARRAY['Glutes', 'Core']::TEXT[]
WHERE "isPublic" = true AND "userId" IS NULL AND "name" = 'Goblet Squat'
  AND "secondaryMuscles" = '{}';

UPDATE "Exercise" SET "secondaryMuscles" = ARRAY['Glutes', 'Hamstrings']::TEXT[]
WHERE "isPublic" = true AND "userId" IS NULL AND "name" = 'Bulgarian Split Squat'
  AND "secondaryMuscles" = '{}';

UPDATE "Exercise" SET "secondaryMuscles" = ARRAY['Glutes', 'Hamstrings']::TEXT[]
WHERE "isPublic" = true AND "userId" IS NULL AND "name" = 'Leg Press'
  AND "secondaryMuscles" = '{}';

UPDATE "Exercise" SET "secondaryMuscles" = ARRAY['Glutes']::TEXT[]
WHERE "isPublic" = true AND "userId" IS NULL AND "name" = 'Hack Squat'
  AND "secondaryMuscles" = '{}';

UPDATE "Exercise" SET "secondaryMuscles" = ARRAY['Glutes', 'Hamstrings']::TEXT[]
WHERE "isPublic" = true AND "userId" IS NULL AND "name" = 'Lunge'
  AND "secondaryMuscles" = '{}';

UPDATE "Exercise" SET "secondaryMuscles" = ARRAY['Glutes', 'Hamstrings']::TEXT[]
WHERE "isPublic" = true AND "userId" IS NULL AND "name" = 'Walking Lunge'
  AND "secondaryMuscles" = '{}';

UPDATE "Exercise" SET "secondaryMuscles" = ARRAY['Glutes', 'Calves']::TEXT[]
WHERE "isPublic" = true AND "userId" IS NULL AND "name" = 'Box Jump'
  AND "secondaryMuscles" = '{}';

UPDATE "Exercise" SET "secondaryMuscles" = ARRAY['Glutes', 'Calves']::TEXT[]
WHERE "isPublic" = true AND "userId" IS NULL AND "name" = 'Sled Push'
  AND "secondaryMuscles" = '{}';

UPDATE "Exercise" SET "secondaryMuscles" = ARRAY['Glutes', 'Back']::TEXT[]
WHERE "isPublic" = true AND "userId" IS NULL AND "name" = 'Romanian Deadlift'
  AND "secondaryMuscles" = '{}';

UPDATE "Exercise" SET "secondaryMuscles" = ARRAY['Glutes', 'Back']::TEXT[]
WHERE "isPublic" = true AND "userId" IS NULL AND "name" = 'Stiff-Leg Deadlift'
  AND "secondaryMuscles" = '{}';

UPDATE "Exercise" SET "secondaryMuscles" = ARRAY['Glutes', 'Back']::TEXT[]
WHERE "isPublic" = true AND "userId" IS NULL AND "name" = 'Good Morning'
  AND "secondaryMuscles" = '{}';

UPDATE "Exercise" SET "secondaryMuscles" = ARRAY['Hamstrings']::TEXT[]
WHERE "isPublic" = true AND "userId" IS NULL AND "name" = 'Hip Thrust'
  AND "secondaryMuscles" = '{}';

UPDATE "Exercise" SET "secondaryMuscles" = ARRAY['Hamstrings']::TEXT[]
WHERE "isPublic" = true AND "userId" IS NULL AND "name" = 'Glute Bridge'
  AND "secondaryMuscles" = '{}';

UPDATE "Exercise" SET "secondaryMuscles" = ARRAY['Hamstrings']::TEXT[]
WHERE "isPublic" = true AND "userId" IS NULL AND "name" = 'Cable Kickback'
  AND "secondaryMuscles" = '{}';

UPDATE "Exercise" SET "secondaryMuscles" = ARRAY['Forearms']::TEXT[]
WHERE "isPublic" = true AND "userId" IS NULL AND "name" = 'Hammer Curl'
  AND "secondaryMuscles" = '{}';

UPDATE "Exercise" SET "secondaryMuscles" = ARRAY['Back']::TEXT[]
WHERE "isPublic" = true AND "userId" IS NULL AND "name" = 'Chin-up (Biceps)'
  AND "secondaryMuscles" = '{}';

UPDATE "Exercise" SET "secondaryMuscles" = ARRAY['Chest', 'Shoulders']::TEXT[]
WHERE "isPublic" = true AND "userId" IS NULL AND "name" = 'Close-Grip Bench Press'
  AND "secondaryMuscles" = '{}';

UPDATE "Exercise" SET "secondaryMuscles" = ARRAY['Chest', 'Shoulders']::TEXT[]
WHERE "isPublic" = true AND "userId" IS NULL AND "name" = 'Tricep Dip'
  AND "secondaryMuscles" = '{}';

UPDATE "Exercise" SET "secondaryMuscles" = ARRAY['Chest', 'Shoulders']::TEXT[]
WHERE "isPublic" = true AND "userId" IS NULL AND "name" = 'Diamond Push-ups'
  AND "secondaryMuscles" = '{}';

UPDATE "Exercise" SET "secondaryMuscles" = ARRAY['Hip Flexors']::TEXT[]
WHERE "isPublic" = true AND "userId" IS NULL AND "name" = 'Hanging Leg Raise'
  AND "secondaryMuscles" = '{}';

UPDATE "Exercise" SET "secondaryMuscles" = ARRAY['Shoulders']::TEXT[]
WHERE "isPublic" = true AND "userId" IS NULL AND "name" = 'Ab Wheel Rollout'
  AND "secondaryMuscles" = '{}';

UPDATE "Exercise" SET "secondaryMuscles" = ARRAY['Forearms', 'Back']::TEXT[]
WHERE "isPublic" = true AND "userId" IS NULL AND "name" = 'Farmer''s Walk'
  AND "secondaryMuscles" = '{}';

UPDATE "Exercise" SET "secondaryMuscles" = ARRAY['Biceps', 'Quads', 'Hamstrings']::TEXT[]
WHERE "isPublic" = true AND "userId" IS NULL AND "name" = 'Rowing Machine'
  AND "secondaryMuscles" = '{}';

UPDATE "Exercise" SET "secondaryMuscles" = ARRAY['Chest', 'Quads']::TEXT[]
WHERE "isPublic" = true AND "userId" IS NULL AND "name" = 'Burpee'
  AND "secondaryMuscles" = '{}';
