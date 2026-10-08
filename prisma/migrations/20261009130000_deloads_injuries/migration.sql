-- CreateEnum
CREATE TYPE "InjuryRegion" AS ENUM ('LOWER_BACK', 'SHOULDER', 'KNEE', 'ELBOW', 'WRIST');

-- AlterTable
ALTER TABLE "WorkoutSession" ADD COLUMN     "deloadId" TEXT;

-- AlterTable
ALTER TABLE "WorkoutExercise" ADD COLUMN     "swapRegion" "InjuryRegion",
ADD COLUMN     "swappedFromName" TEXT;

-- CreateTable
CREATE TABLE "Injury" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "region" "InjuryRegion" NOT NULL,
    "note" TEXT,
    "resolvedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Injury_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Deload" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "startDate" TEXT NOT NULL,
    "endDate" TEXT NOT NULL,
    "volumeCut" INTEGER NOT NULL DEFAULT 40,
    "intensityCut" INTEGER NOT NULL DEFAULT 10,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Deload_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "Injury_userId_resolvedAt_idx" ON "Injury"("userId", "resolvedAt");

-- CreateIndex
CREATE INDEX "Deload_userId_endDate_idx" ON "Deload"("userId", "endDate");

-- AddForeignKey
ALTER TABLE "WorkoutSession" ADD CONSTRAINT "WorkoutSession_deloadId_fkey" FOREIGN KEY ("deloadId") REFERENCES "Deload"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Injury" ADD CONSTRAINT "Injury_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Deload" ADD CONSTRAINT "Deload_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;


-- At most one ACTIVE injury per body area per user (a resolved one can be
-- re-flagged later). Partial index: Prisma can't express it in the schema.
CREATE UNIQUE INDEX "Injury_userId_region_active_key" ON "Injury"("userId", "region") WHERE "resolvedAt" IS NULL;
