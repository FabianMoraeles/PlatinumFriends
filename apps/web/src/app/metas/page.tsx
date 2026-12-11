import Link from 'next/link';
import type { Goal } from '@gc/types';
import { GoalRow } from '@/components/goal-row';
import { TargetIcon } from '@/components/icons';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { SectionLabel } from '@/components/ui/card';
import { api } from '@/lib/api';
import { requireUser } from '@/lib/session';

export const metadata = { title: 'Mis metas' };

export default async function GoalsPage() {
  const { accessToken } = await requireUser();
  const goals = await api.goals(accessToken);

  const active = goals.filter((goal) => ['PLANNED', 'IN_PROGRESS', 'PAUSED'].includes(goal.status));
  const done = goals.filter((goal) => goal.status === 'COMPLETED');
  const dropped = goals.filter((goal) => goal.status === 'ABANDONED');

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div className="space-y-1">
          <h1 className="text-xl font-semibold tracking-tight text-ink-strong">Mis metas</h1>
          <p className="text-sm text-muted">Lo que quieres completar, y lo que te falta para ello.</p>
        </div>
        <Link href="/juegos">
          <Button variant="outline" size="sm">
            Elegir un juego
          </Button>
        </Link>
      </header>

      {goals.length === 0 ? (
        <EmptyGoals />
      ) : (
        <div className="space-y-8">
          <GoalSection title="En curso" goals={active} />
          <GoalSection title="Cumplidas" goals={done} />
          <GoalSection title="Abandonadas" goals={dropped} />
        </div>
      )}
    </div>
  );
}

function GoalSection({ title, goals }: { title: string; goals: Goal[] }) {
  if (goals.length === 0) return null;

  return (
    <section className="space-y-3">
      <SectionLabel>
        {title} <span className="numeric ml-1 text-muted/70">{goals.length}</span>
      </SectionLabel>
      <div className="space-y-2">
        {goals.map((goal) => (
          <GoalRow key={goal.id} goal={goal} />
        ))}
      </div>
    </section>
  );
}

function EmptyGoals() {
  return (
    <Card>
      <CardContent className="space-y-4 px-6 py-14 text-center">
        <span className="mx-auto grid h-11 w-11 place-items-center rounded-field bg-accent/12 text-accent">
          <TargetIcon className="h-5 w-5" />
        </span>
        <p className="mx-auto max-w-sm text-sm leading-relaxed text-muted">
          Todavia no tienes metas. Abre un juego de tu biblioteca y ponte una: cuando llegues al
          100%, se cierra sola.
        </p>
        <Link href="/juegos">
          <Button size="sm">Ver mis juegos</Button>
        </Link>
      </CardContent>
    </Card>
  );
}
