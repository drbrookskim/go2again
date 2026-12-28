-- AlterTable
ALTER TABLE "Visit" ADD COLUMN "evidenceAt" DATETIME;

-- CreateIndex
CREATE INDEX "Visit_userId_placeId_evidenceAt_idx" ON "Visit"("userId", "placeId", "evidenceAt");
