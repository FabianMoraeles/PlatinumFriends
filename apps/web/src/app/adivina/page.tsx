import { GamedleBoard } from '@/components/gamedle-board';
import { api } from '@/lib/api';
import { requireUser } from '@/lib/session';

export const metadata = { title: 'Adivina el juego' };

export default async function GamedlePage() {
  const { accessToken } = await requireUser();
  const state = await api.gamedleState(accessToken);

  return (
    <div className="mx-auto max-w-5xl space-y-5">
      <header className="space-y-1">
        <h1 className="text-xl font-semibold tracking-tight text-ink-strong">Adivina el juego</h1>
        <p className="text-sm leading-relaxed text-muted">
          Un juego de Steam distinto cada dia. Cada intento compara plataformas, generos, año,
          clasificacion ESRB, logros, modo de juego, desarrollador y editora contra el secreto.
        </p>
      </header>

      <GamedleBoard state={state} />
    </div>
  );
}
