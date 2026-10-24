-- AlterTable
ALTER TABLE "WorkoutTemplate" ADD COLUMN     "shareCode" TEXT;

-- CreateIndex
CREATE UNIQUE INDEX "WorkoutTemplate_shareCode_key" ON "WorkoutTemplate"("shareCode");
