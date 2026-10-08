-- AlterTable
ALTER TABLE "TemplateExercise" ADD COLUMN     "targetPercent1RM" INTEGER,
ADD COLUMN     "targetRpe" DECIMAL(3,1);

-- AlterTable
ALTER TABLE "WorkoutExercise" ADD COLUMN     "targetBasisE1rm" DECIMAL(6,2),
ADD COLUMN     "targetRepsMax" INTEGER,
ADD COLUMN     "targetRepsMin" INTEGER,
ADD COLUMN     "targetRpe" DECIMAL(3,1),
ADD COLUMN     "targetWeightKg" DECIMAL(6,2);

