-- CreateEnum
CREATE TYPE "SyncStatus" AS ENUM ('RUNNING', 'OK', 'PARTIAL', 'FAILED');

-- AlterTable
ALTER TABLE "external_accounts" ADD COLUMN     "avatarUrl" TEXT,
ADD COLUMN     "lastSyncError" TEXT,
ADD COLUMN     "lastSyncStatus" "SyncStatus",
ADD COLUMN     "profileUrl" TEXT;

-- AlterTable
ALTER TABLE "user_games" ADD COLUMN     "achievementsTotal" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "achievementsUnlocked" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "lastSyncAt" TIMESTAMP(3),
ADD COLUMN     "syncedPlaytime" INTEGER;

-- CreateIndex
CREATE UNIQUE INDEX "game_platforms_platformId_externalGameId_key" ON "game_platforms"("platformId", "externalGameId");
