-- AlterTable
ALTER TABLE "WorkoutSet" ADD COLUMN     "clientId" TEXT;

-- CreateIndex
CREATE UNIQUE INDEX "WorkoutSet_clientId_key" ON "WorkoutSet"("clientId");

