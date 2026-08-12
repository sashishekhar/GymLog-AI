-- DropIndex
DROP INDEX "Food_name_idx";

-- DropIndex
DROP INDEX "User_email_idx";

-- CreateIndex
CREATE INDEX "Food_userId_name_idx" ON "Food"("userId", "name");
