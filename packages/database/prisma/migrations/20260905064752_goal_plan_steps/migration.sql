-- AlterTable
ALTER TABLE "goals" ADD COLUMN     "planGeneratedAt" TIMESTAMP(3),
ADD COLUMN     "planSummary" TEXT;

-- CreateTable
CREATE TABLE "goal_plan_steps" (
    "id" TEXT NOT NULL,
    "goalId" TEXT NOT NULL,
    "order" INTEGER NOT NULL,
    "title" TEXT NOT NULL,
    "description" TEXT,
    "achievementId" TEXT,
    "done" BOOLEAN NOT NULL DEFAULT false,
    "doneAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "goal_plan_steps_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "goal_plan_steps_goalId_idx" ON "goal_plan_steps"("goalId");

-- AddForeignKey
ALTER TABLE "goal_plan_steps" ADD CONSTRAINT "goal_plan_steps_goalId_fkey" FOREIGN KEY ("goalId") REFERENCES "goals"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "goal_plan_steps" ADD CONSTRAINT "goal_plan_steps_achievementId_fkey" FOREIGN KEY ("achievementId") REFERENCES "achievements"("id") ON DELETE SET NULL ON UPDATE CASCADE;
