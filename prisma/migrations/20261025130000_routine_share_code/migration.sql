-- AlterTable
ALTER TABLE "WeeklyRoutine" ADD COLUMN     "shareCode" TEXT;

-- CreateIndex
CREATE UNIQUE INDEX "WeeklyRoutine_shareCode_key" ON "WeeklyRoutine"("shareCode");
