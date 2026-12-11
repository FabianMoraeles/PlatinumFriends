-- CreateEnum
CREATE TYPE "TrophyTier" AS ENUM ('BRONZE', 'SILVER', 'GOLD', 'PLATINUM');

-- AlterTable
ALTER TABLE "achievements" ADD COLUMN     "tier" "TrophyTier";
