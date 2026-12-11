'use client';

import { useEffect, useState, useTransition } from 'react';
import type { GamedleGuessResult, GamedleMatch, GamedleState } from '@gc/types';
import { gamedleGuessAction } from '@/app/actions/gamedle';
import { CheckIcon, TrophyIcon } from '@/components/icons';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { cn } from '@/lib/utils';

const STORAGE_PREFIX = 'gc:gamedle:';

interface StoredProgress {
  date: string;
  guesses: GamedleGuessResult[];
}

function loadProgress(date: string): GamedleGuessResult[] {
  try {
    const raw = localStorage.getItem(`${STORAGE_PREFIX}${date}`);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as StoredProgress;
    return parsed.date === date ? parsed.guesses : [];
  } catch {
    return [];
  }
}

function saveProgress(date: string, guesses: GamedleGuessResult[]) {
  try {
    localStorage.setItem(`${STORAGE_PREFIX}${date}`, JSON.stringify({ date, guesses } satisfies StoredProgress));
  } catch {
    // localStorage puede fallar (privado, cuota llena); no es critico para jugar.
  }
}

export function GamedleBoard({ state }: { state: GamedleState }) {
  const [guesses, setGuesses] = useState<GamedleGuessResult[]>([]);
  const [hydrated, setHydrated] = useState(false);
  const [draft, setDraft] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  useEffect(() => {
    setGuesses(loadProgress(state.date));
    setHydrated(true);
  }, [state.date]);

  const gameOver = guesses.length > 0 && guesses[guesses.length - 1].gameOver;
  const won = guesses.some((guess) => guess.correct);
  const attemptsUsed = guesses.length;
  const reveal = gameOver ? guesses[guesses.length - 1].secretReveal : null;

  function submitGuess(event: React.FormEvent) {
    event.preventDefault();
    const text = draft.trim();
    if (!text || pending || gameOver) return;
    setError(null);

    startTransition(async () => {
      const actionState = await gamedleGuessAction(text, attemptsUsed + 1);
      if (actionState.status === 'error' || !actionState.result) {
        setError(actionState.message ?? 'Algo salio mal. Intentalo otra vez.');
        return;
      }
      const next = [...guesses, actionState.result];
      setGuesses(next);
      saveProgress(actionState.result.date, next);
      setDraft('');
    });
  }

  if (!hydrated) {
    return <div className="h-32" />;
  }

  return (
    <div className="space-y-4">
      <Card>
        <CardContent className="space-y-3 p-5">
          {!gameOver ? (
            <>
              <p className="numeric text-sm text-muted">
                Intento {attemptsUsed + 1} de {state.maxGuesses}
              </p>
              <form onSubmit={submitGuess} className="flex gap-2">
                <input
                  value={draft}
                  onChange={(event) => setDraft(event.target.value)}
                  placeholder="Nombre del juego..."
                  autoComplete="off"
                  disabled={pending}
                  className="h-10 w-full min-w-0 rounded-field border border-line bg-canvas/60 px-3 text-sm text-ink placeholder:text-muted/70 focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/25"
                />
                <Button type="submit" disabled={pending || !draft.trim()}>
                  {pending ? '...' : 'Adivinar'}
                </Button>
              </form>
            </>
          ) : (
            <div
              className={cn(
                'flex items-center gap-2.5 rounded-field border px-3.5 py-3 text-sm',
                won
                  ? 'border-positive/35 bg-positive/10 text-positive'
                  : 'border-caution/35 bg-caution/10 text-caution',
              )}
            >
              {won ? <TrophyIcon className="h-4 w-4 shrink-0" /> : <CheckIcon className="h-4 w-4 shrink-0" />}
              <span>
                {won ? `Lo adivinaste en ${attemptsUsed} intento${attemptsUsed === 1 ? '' : 's'}.` : 'Se te acabaron los intentos.'}
                {reveal && (
                  <>
                    {' '}
                    Era <strong className="font-semibold">{reveal.name}</strong>.
                  </>
                )}
              </span>
            </div>
          )}

          {error && <p className="text-sm text-danger">{error}</p>}
        </CardContent>
      </Card>

      {guesses.length > 0 && <GuessTable guesses={[...guesses].reverse()} />}
    </div>
  );
}

/**
 * Cuadricula de columnas fijas, una fila por intento: mismo formato que
 * Gamedle (nombre, plataformas, generos, año, ESRB, logros, modo, estudio,
 * editora), coloreado segun que tan cerca esta cada dato del secreto.
 */
const GRID_TEMPLATE =
  'grid-cols-[180px_110px_150px_70px_64px_84px_150px_140px_140px]';

const COLUMNS = [
  'Nombre',
  'Plataformas',
  'Generos',
  'Año',
  'ESRB',
  'Logros',
  'Modo de juego',
  'Desarrollador',
  'Editora',
];

function GuessTable({ guesses }: { guesses: GamedleGuessResult[] }) {
  return (
    <div className="overflow-x-auto rounded-card border border-line">
      <div className="min-w-[1130px]">
        <div className={cn('grid gap-1 bg-raised p-1', GRID_TEMPLATE)}>
          {COLUMNS.map((label) => (
            <div
              key={label}
              className="flex items-center justify-center rounded-field bg-canvas px-2 py-2 text-center text-[0.7rem] font-semibold uppercase tracking-wide text-ink-strong"
            >
              {label}
            </div>
          ))}
        </div>

        <div className="space-y-1 p-1 pt-0">
          {guesses.map((guess, index) => (
            <GuessRow key={guesses.length - index} guess={guess} />
          ))}
        </div>
      </div>
    </div>
  );
}

function GuessRow({ guess }: { guess: GamedleGuessResult }) {
  const { comparison } = guess;

  return (
    <div className={cn('grid gap-1', GRID_TEMPLATE)}>
      <div className="flex items-center gap-2 overflow-hidden rounded-field bg-overlay p-1.5">
        {guess.coverUrl ? (
          /* eslint-disable-next-line @next/next/no-img-element */
          <img src={guess.coverUrl} alt="" className="h-11 w-11 shrink-0 rounded object-cover" />
        ) : (
          <span className="h-11 w-11 shrink-0 rounded bg-canvas" />
        )}
        <span className="min-w-0 truncate text-xs font-medium text-ink">{guess.name}</span>
      </div>

      <Cell tone={toneForMatch(comparison.platforms.match)}>{platformLabel(comparison.platforms.value)}</Cell>
      <Cell tone={toneForMatch(comparison.genres.match)}>{comparison.genres.value.join(', ') || 'Sin datos'}</Cell>
      <Cell tone={toneForDirection(comparison.year.direction)}>
        {comparison.year.value ?? '?'} {arrowGlyph(comparison.year.direction)}
      </Cell>
      <Cell tone={toneForMatch(comparison.esrbRating.match)}>{esrbLabel(comparison.esrbRating.value)}</Cell>
      <Cell tone={toneForDirection(comparison.achievementsTotal.direction)}>
        {comparison.achievementsTotal.value} {arrowGlyph(comparison.achievementsTotal.direction)}
      </Cell>
      <Cell tone={toneForMatch(comparison.gameModes.match)}>{comparison.gameModes.value.join(', ') || 'Sin datos'}</Cell>
      <Cell tone={toneForMatch(comparison.developers.match)}>{comparison.developers.value.join(', ') || 'Sin datos'}</Cell>
      <Cell tone={toneForMatch(comparison.publishers.match)}>{comparison.publishers.value.join(', ') || 'Sin datos'}</Cell>
    </div>
  );
}

function Cell({ tone, children }: { tone: 'positive' | 'caution' | 'danger'; children: React.ReactNode }) {
  const toneClasses: Record<typeof tone, string> = {
    positive: 'bg-positive/25 text-ink-strong',
    caution: 'bg-caution/25 text-ink-strong',
    danger: 'bg-danger/20 text-ink-strong',
  };

  return (
    <div
      className={cn(
        'numeric flex items-center justify-center overflow-hidden rounded-field px-2 py-1.5 text-center text-xs font-medium leading-tight',
        toneClasses[tone],
      )}
    >
      <span className="line-clamp-3">{children}</span>
    </div>
  );
}

function toneForMatch(match: GamedleMatch): 'positive' | 'caution' | 'danger' {
  if (match === 'full') return 'positive';
  if (match === 'partial') return 'caution';
  return 'danger';
}

function toneForDirection(direction: 'up' | 'down' | 'equal' | null): 'positive' | 'caution' | 'danger' {
  if (direction === 'equal') return 'positive';
  if (direction === null) return 'danger';
  return 'caution';
}

function arrowGlyph(direction: 'up' | 'down' | 'equal' | null): string {
  if (direction === 'up') return '▲';
  if (direction === 'down') return '▼';
  if (direction === 'equal') return '✓';
  return '';
}

const ESRB_LABELS: Record<string, string> = {
  ec: 'EC',
  e: 'E',
  e10: 'E10+',
  t: 'T',
  m: 'M',
  ao: 'AO',
  rp: 'RP',
};

function esrbLabel(rating: string | null): string {
  if (!rating) return 'Sin datos';
  return ESRB_LABELS[rating.toLowerCase()] ?? rating.toUpperCase();
}

function platformLabel(platforms: { windows: boolean; mac: boolean; linux: boolean }): string {
  const parts: string[] = [];
  if (platforms.windows) parts.push('Windows');
  if (platforms.mac) parts.push('Mac');
  if (platforms.linux) parts.push('Linux');
  return parts.join(', ') || 'Sin datos';
}
