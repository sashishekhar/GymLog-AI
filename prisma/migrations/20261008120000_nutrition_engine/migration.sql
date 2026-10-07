-- CreateEnum
CREATE TYPE "FoodSource" AS ENUM ('USER', 'LEGACY', 'CURATED', 'USDA', 'ESTIMATE');

-- AlterTable
ALTER TABLE "Food" ADD COLUMN     "source" "FoodSource" NOT NULL DEFAULT 'USER',
ADD COLUMN     "sourceKey" TEXT;

-- AlterTable
ALTER TABLE "MealItem" ADD COLUMN     "grams" DECIMAL(8,2),
ADD COLUMN     "label" TEXT;

-- CreateTable
CREATE TABLE "SavedMeal" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "items" JSONB NOT NULL,
    "timesUsed" INTEGER NOT NULL DEFAULT 0,
    "lastUsedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "SavedMeal_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "SavedMeal_userId_lastUsedAt_idx" ON "SavedMeal"("userId", "lastUsedAt");

-- CreateIndex
CREATE UNIQUE INDEX "Food_sourceKey_key" ON "Food"("sourceKey");

-- AddForeignKey
ALTER TABLE "SavedMeal" ADD CONSTRAINT "SavedMeal_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;


-- Every Food row that exists before this migration was either created by the
-- old meal pipeline (Gemini-invented per-serving macros) or by hand; they
-- cannot be told apart, so none is trusted as a nutrition source. New rows
-- default to USER (manual entry) or carry an explicit source.
UPDATE "Food" SET "source" = 'LEGACY';

-- At most one saved meal per user per name, case-insensitively (mirrors the
-- Food (userId, lower(name)) index).
CREATE UNIQUE INDEX "SavedMeal_userId_lower_name_key" ON "SavedMeal"("userId", lower("name"));
