'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState, useTransition } from 'react';
import type { UserGameDetail } from '@gc/types';
import { removeGameAction, toggleCompletedAction } from '@/app/actions/games';
import {
  createGoalAction,
  generatePlanAction,
  removeGoalAction,
  updateGoalStatusAction,
} from '@/app/actions/goals';
import { CheckIcon, SparkIcon, TargetIcon, TrophyIcon } from '@/components/icons';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import type { ActionState } from '@/lib/action-state';
import { completionLabel, GOAL_STATUS_LABELS } from '@/lib/completion';

/**
 * Acciones sobre un juego del perfil: marcar completado, ponerle meta o
 * quitarlo. Se marca completado a mano solo cuando la plataforma no lo puede
 * decidir sola.
 */
export function GameActions({ userGame }: { userGame: UserGameDetail }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [feedback, setFeedback] = useState<ActionState | null>(null);
  const [showGoalDate, setShowGoalDate] = useState(false);
  const [targetDate, setTargetDate] = useState('');

  const derivedFromAchievements = userGame.achievementsTotal > 0;
  const goal = userGame.goal;
  const goalOpen = goal && goal.status !== 'COMPLETED' && goal.status !== 'ABANDONED';
  const canPlan = !userGame.completed && derivedFromAchievements;

  function run(action: () => Promise<ActionState>) {
    setFeedback(null);
    startTransition(async () => setFeedback(await action()));
  }

  function generatePlan() {
    setFeedback(null);
    startTransition(async () => {
      const result = await generatePlanAction(userGame.id);
      setFeedback(result);
      if (result.status === 'success') {
        router.push('/metas');
      }
    });
  }

  return (
    <div className="space-y-3 border-t border-line pt-4">
      <div className="flex flex-wrap items-center gap-2">
        {derivedFromAchievements ? (
          <p className="flex items-center gap-1.5 text-xs text-muted">
            <TrophyIcon className="h-3.5 w-3.5" />
            {userGame.platform.slug === 'playstation'
              ? 'El completado sale de tus trofeos: consigue el platino y se marca solo.'
              : 'El completado sale de los logros: llega al 100% y se marca solo.'}
          </p>
        ) : (
          <Button
            size="sm"
            variant={userGame.completed ? 'outline' : 'primary'}
            disabled={pending}
            onClick={() => run(() => toggleCompletedAction(userGame.id, !userGame.completed))}
          >
            <CheckIcon className="h-4 w-4" />
            {userGame.completed
              ? 'Desmarcar'
              : `Marcar como ${completionLabel(userGame.platform.slug).toLowerCase()}`}
          </Button>
        )}
      </div>

      <div className="flex flex-wrap items-center gap-2">
        {goalOpen ? (
          <>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-accent/14 px-2.5 py-1 text-xs font-medium text-accent-dim">
              <TargetIcon className="h-3.5 w-3.5" />
              Meta {GOAL_STATUS_LABELS[goal.status].toLowerCase()}
              {goal.targetDate ? ` - ${new Date(goal.targetDate).toLocaleDateString('es')}` : ''}
            </span>
            <Button
              variant="ghost"
              size="sm"
              disabled={pending}
              onClick={() => run(() => updateGoalStatusAction(goal.id, 'COMPLETED'))}
            >
              Dar por cumplida
            </Button>
            <Button
              variant="ghost"
              size="sm"
              disabled={pending}
              onClick={() => run(() => removeGoalAction(goal.id))}
            >
              Quitar meta
            </Button>
          </>
        ) : userGame.completed ? null : showGoalDate ? (
          <div className="flex flex-wrap items-center gap-2">
            <Input
              type="date"
              value={targetDate}
              onChange={(event) => setTargetDate(event.target.value)}
              className="h-9 w-auto"
              aria-label="Fecha objetivo"
            />
            <Button
              size="sm"
              disabled={pending}
              onClick={() => {
                run(() => createGoalAction(userGame.id, targetDate || undefined));
                setShowGoalDate(false);
              }}
            >
              Crear meta
            </Button>
            <Button variant="ghost" size="sm" onClick={() => setShowGoalDate(false)}>
              Cancelar
            </Button>
          </div>
        ) : (
          <Button variant="outline" size="sm" onClick={() => setShowGoalDate(true)}>
            <TargetIcon className="h-4 w-4" />
            Ponerme una meta
          </Button>
        )}

        {canPlan &&
          (goal?.hasPlan ? (
            <Link href="/metas">
              <Button variant="outline" size="sm">
                <SparkIcon className="h-4 w-4" />
                Ver plan de platino
              </Button>
            </Link>
          ) : (
            <Button variant="outline" size="sm" disabled={pending} onClick={generatePlan}>
              <SparkIcon className="h-4 w-4" />
              {pending ? 'Generando plan...' : 'Platino'}
            </Button>
          ))}

        <Button
          variant="ghost"
          size="sm"
          className="ml-auto text-muted hover:text-danger"
          disabled={pending}
          onClick={() => run(() => removeGameAction(userGame.id))}
        >
          Quitar de mi perfil
        </Button>
      </div>

      {feedback?.message && (
        <p
          role="status"
          className={
            feedback.status === 'error'
              ? 'text-sm text-danger'
              : 'flex items-center gap-1.5 text-sm text-positive'
          }
        >
          {feedback.status !== 'error' && <CheckIcon className="h-3.5 w-3.5" />}
          {feedback.message}
        </p>
      )}
    </div>
  );
}
