'use client';

import Link from 'next/link';
import { useState, useTransition } from 'react';
import type { Goal } from '@gc/types';
import { removeGoalAction, toggleGoalStepAction, updateGoalStatusAction } from '@/app/actions/goals';
import { ProgressBar } from '@/components/game-card';
import { CoverImage } from '@/components/cover-image';
import { CheckIcon, PLATFORM_ICONS, SparkIcon, TrophyIcon } from '@/components/icons';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import type { ActionState } from '@/lib/action-state';
import { GOAL_STATUS_LABELS } from '@/lib/completion';
import { cn, formatDate } from '@/lib/utils';

export function GoalRow({ goal }: { goal: Goal }) {
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);

  const userGame = goal.userGame;
  const PlatformIcon = PLATFORM_ICONS[userGame.platform.slug as keyof typeof PLATFORM_ICONS];
  const open = goal.status !== 'COMPLETED' && goal.status !== 'ABANDONED';
  const overdue = open && goal.targetDate ? new Date(goal.targetDate) < new Date() : false;

  function run(action: () => Promise<ActionState>) {
    setError(null);
    startTransition(async () => {
      const result = await action();
      if (result.status === 'error') setError(result.message ?? 'No se pudo');
    });
  }

  return (
    <Card className="p-4">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
        <Link href={`/juegos/${userGame.id}`} className="flex min-w-0 flex-1 items-center gap-3">
          <CoverImage
            src={userGame.game.coverUrl}
            className="h-12 w-[102px] shrink-0 rounded object-cover"
            fallback={
              <span className="grid h-12 w-[102px] shrink-0 place-items-center rounded bg-overlay text-muted/60">
                {PlatformIcon && <PlatformIcon className="h-5 w-5" />}
              </span>
            }
          />

          <div className="min-w-0 flex-1 space-y-1.5">
            <div className="flex flex-wrap items-center gap-2">
              <span className="truncate text-sm font-medium text-ink">{userGame.game.name}</span>
              {goal.status === 'COMPLETED' ? (
                <Badge tone="positive">
                  <CheckIcon className="h-3 w-3" />
                  Cumplida
                </Badge>
              ) : (
                <Badge tone={overdue ? 'caution' : 'accent'}>
                  {GOAL_STATUS_LABELS[goal.status]}
                </Badge>
              )}
            </div>

            {userGame.achievementsTotal > 0 ? (
              <>
                <ProgressBar
                  value={userGame.completionPercentage}
                  complete={userGame.completed}
                />
                <p className="numeric text-xs text-muted">
                  {goal.remainingAchievements === 0
                    ? 'Todos los logros conseguidos'
                    : `Te faltan ${goal.remainingAchievements} de ${userGame.achievementsTotal} logros`}
                </p>
              </>
            ) : (
              <p className="text-xs text-muted">
                {userGame.platform.name} - sin logros que seguir
              </p>
            )}

            {goal.targetDate && (
              <p className={overdue ? 'text-xs text-caution' : 'text-xs text-muted'}>
                {overdue ? 'Se paso la fecha: ' : 'Para el '}
                {formatDate(goal.targetDate)}
              </p>
            )}
          </div>
        </Link>

        {open && (
          <div className="flex shrink-0 items-center gap-1">
            <Button
              variant="ghost"
              size="sm"
              disabled={pending}
              onClick={() => run(() => updateGoalStatusAction(goal.id, 'COMPLETED'))}
            >
              <TrophyIcon className="h-3.5 w-3.5" />
              Cumplida
            </Button>
            <Button
              variant="ghost"
              size="sm"
              className="text-muted hover:text-danger"
              disabled={pending}
              onClick={() => run(() => removeGoalAction(goal.id))}
            >
              Quitar
            </Button>
          </div>
        )}
      </div>

      {goal.hasPlan && <PlanChecklist goal={goal} pending={pending} onToggle={run} />}

      {error && <p className="pt-2 text-sm text-danger">{error}</p>}
    </Card>
  );
}

function PlanChecklist({
  goal,
  pending,
  onToggle,
}: {
  goal: Goal;
  pending: boolean;
  onToggle: (action: () => Promise<ActionState>) => void;
}) {
  const doneCount = goal.planSteps.filter((step) => step.done).length;

  return (
    <div className="mt-3 space-y-2.5 border-t border-line pt-3">
      <div className="flex items-center justify-between">
        <p className="flex items-center gap-1.5 text-xs font-medium text-soft">
          <SparkIcon className="h-3.5 w-3.5 text-accent" />
          Plan de platino
        </p>
        <span className="numeric text-xs text-muted">
          {doneCount}/{goal.planSteps.length}
        </span>
      </div>

      {goal.planSummary && <p className="text-xs leading-relaxed text-muted">{goal.planSummary}</p>}

      <ul className="space-y-2">
        {goal.planSteps.map((step) => (
          <li key={step.id} className="flex items-start gap-2.5">
            <button
              type="button"
              disabled={pending}
              onClick={() => onToggle(() => toggleGoalStepAction(step.id, !step.done))}
              aria-label={step.done ? 'Desmarcar paso' : 'Marcar paso como hecho'}
              className={cn(
                'mt-0.5 grid h-4 w-4 shrink-0 place-items-center rounded border transition-colors',
                step.done
                  ? 'border-accent bg-accent text-accent-ink'
                  : 'border-line-strong text-transparent hover:border-accent',
              )}
            >
              <CheckIcon className="h-3 w-3" />
            </button>

            <div className="min-w-0 flex-1">
              <p className={step.done ? 'text-sm text-muted line-through' : 'text-sm text-ink'}>
                {step.title}
              </p>
              {step.description && (
                <p className="text-xs leading-relaxed text-muted">{step.description}</p>
              )}
              {step.achievementUnlocked && !step.done && (
                <p className="text-[0.6875rem] text-positive">Ya tienes este logro</p>
              )}
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}
