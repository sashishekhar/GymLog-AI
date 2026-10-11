-- WorkoutExercise.targetSets was added to schema.prisma in 1e9b185 without a
-- migration (databases synced with `db push` already have it), so IF NOT EXISTS
-- keeps this a no-op there.
-- AlterTable
ALTER TABLE "WorkoutExercise" ADD COLUMN IF NOT EXISTS "targetSets" INTEGER;
