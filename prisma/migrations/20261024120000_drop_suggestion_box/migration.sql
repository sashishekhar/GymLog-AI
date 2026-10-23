-- Remove the temporary customer feedback box (feature retired). This
-- permanently deletes the stored feedback entries.
-- DropForeignKey
ALTER TABLE "Suggestion" DROP CONSTRAINT "Suggestion_userId_fkey";

-- DropTable
DROP TABLE "Suggestion";

-- DropEnum
DROP TYPE "SuggestionType";

