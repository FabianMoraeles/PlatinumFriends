'use client';

import { useActionState, useEffect, useState, useTransition } from 'react';
import { useFormStatus } from 'react-dom';
import type { GameSummary, Platform } from '@gc/types';
import { addGameAction, searchGamesAction } from '@/app/actions/games';
import { CoverImage } from '@/components/cover-image';
import { CheckIcon, PLATFORM_ICONS } from '@/components/icons';
import { Button } from '@/components/ui/button';
import { FieldHint, FieldLabel, Input, Textarea } from '@/components/ui/input';
import { idleState } from '@/lib/action-state';
import { completionLabel } from '@/lib/completion';
import { cn } from '@/lib/utils';

export function AddGameForm({ platforms }: { platforms: Platform[] }) {
  const [state, formAction] = useActionState(addGameAction, idleState);

  const [query, setQuery] = useState('');
  const [results, setResults] = useState<GameSummary[]>([]);
  const [picked, setPicked] = useState<GameSummary | null>(null);
  const [platform, setPlatform] = useState<string>(platforms[0]?.slug ?? 'other');
  const [completed, setCompleted] = useState(false);
  const [, startTransition] = useTransition();

  // Busca en el catalogo propio mientras se escribe. Si no aparece nada, el
  // nombre escrito se usa tal cual para crear el juego.
  useEffect(() => {
    if (picked || query.trim().length < 2) {
      setResults([]);
      return;
    }

    const timer = setTimeout(() => {
      startTransition(async () => setResults(await searchGamesAction(query)));
    }, 300);

    return () => clearTimeout(timer);
  }, [query, picked]);

  const usesPlatinum = platforms.find((p) => p.slug === platform)?.usesPlatinum ?? false;

  return (
    <form action={formAction} className="space-y-5">
      <input type="hidden" name="gameId" value={picked?.id ?? ''} />
      <input type="hidden" name="gameName" value={picked ? picked.name : query.trim()} />

      <div className="space-y-2">
        <FieldLabel htmlFor="game">Juego</FieldLabel>

        {picked ? (
          <div className="flex items-center gap-3 rounded-field border border-accent/40 bg-accent/8 p-2.5">
            <CoverImage src={picked.coverUrl} className="h-10 w-[86px] rounded object-cover" />
            <span className="min-w-0 flex-1 truncate text-sm font-medium text-ink">
              {picked.name}
            </span>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => {
                setPicked(null);
                setQuery('');
              }}
            >
              Cambiar
            </Button>
          </div>
        ) : (
          <>
            <Input
              id="game"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Hollow Knight"
              autoComplete="off"
              required
            />

            {results.length > 0 && (
              <ul className="divide-y divide-line overflow-hidden rounded-field border border-line bg-raised">
                {results.map((game) => (
                  <li key={game.id}>
                    <button
                      type="button"
                      onClick={() => setPicked(game)}
                      className="flex w-full items-center gap-3 px-3 py-2 text-left transition-colors hover:bg-overlay"
                    >
                      <CoverImage src={game.coverUrl} className="h-8 w-[68px] rounded object-cover" />
                      <span className="min-w-0 flex-1 truncate text-sm text-ink">{game.name}</span>
                    </button>
                  </li>
                ))}
              </ul>
            )}

            <FieldHint>
              Si no aparece en el catalogo, lo creamos con el nombre que escribas.
            </FieldHint>
          </>
        )}
      </div>

      <div className="space-y-2">
        <FieldLabel>Plataforma</FieldLabel>
        <div className="flex flex-wrap gap-2">
          {platforms.map((option) => {
            const Icon = PLATFORM_ICONS[option.slug as keyof typeof PLATFORM_ICONS];
            const active = platform === option.slug;

            return (
              <button
                key={option.slug}
                type="button"
                onClick={() => setPlatform(option.slug)}
                className={cn(
                  'inline-flex items-center gap-2 rounded-field border px-3 py-2 text-sm transition-colors',
                  active
                    ? 'border-accent bg-accent/12 text-ink'
                    : 'border-line text-muted hover:border-line-strong hover:text-ink',
                )}
              >
                {Icon && <Icon className="h-4 w-4" />}
                {option.name}
              </button>
            );
          })}
        </div>
        <input type="hidden" name="platformSlug" value={platform} />
      </div>

      <div className="space-y-2">
        <FieldLabel htmlFor="hours">Horas jugadas</FieldLabel>
        <Input id="hours" name="hours" type="number" min={0} step="0.5" placeholder="0" />
      </div>

      <div className="space-y-3 rounded-field border border-line p-3.5">
        <label className="flex cursor-pointer items-center gap-3">
          <input
            type="checkbox"
            name="completed"
            checked={completed}
            onChange={(event) => setCompleted(event.target.checked)}
            className="h-4 w-4 accent-[var(--gc-accent)]"
          />
          <span className="text-sm font-medium text-ink">
            Ya lo complete
            <span className="ml-1.5 font-normal text-muted">({completionLabel(platform)})</span>
          </span>
        </label>

        {completed && (
          <div className="space-y-4 border-t border-line pt-3">
            <div className="space-y-2">
              <FieldLabel htmlFor="completedAt">Fecha</FieldLabel>
              <Input id="completedAt" name="completedAt" type="date" />
            </div>

            <input
              type="hidden"
              name="completionType"
              value={usesPlatinum ? 'PLATINUM' : 'PLATFORM_100_PERCENT'}
            />

            <div className="space-y-2">
              <FieldLabel htmlFor="completionCriteria">
                Que consideraste completarlo{' '}
                <span className="font-normal text-muted">(opcional)</span>
              </FieldLabel>
              <Input
                id="completionCriteria"
                name="completionCriteria"
                maxLength={200}
                placeholder="Historia + todos los santuarios"
              />
              <FieldHint>
                En Nintendo no hay logros que valgan para todos los juegos, asi que el criterio lo
                pones tu.
              </FieldHint>
            </div>
          </div>
        )}
      </div>

      <div className="space-y-2">
        <FieldLabel htmlFor="notes">
          Notas <span className="font-normal text-muted">(opcional)</span>
        </FieldLabel>
        <Textarea id="notes" name="notes" maxLength={500} placeholder="Me falta el DLC." />
      </div>

      {state.status === 'error' && state.message && (
        <p
          role="alert"
          className="rounded-field border border-danger/35 bg-danger/10 px-3.5 py-2.5 text-sm text-danger"
        >
          {state.message}
        </p>
      )}

      <SubmitButton />
    </form>
  );
}

function SubmitButton() {
  const { pending } = useFormStatus();

  return (
    <Button type="submit" size="lg" className="w-full" disabled={pending}>
      {pending ? (
        'Guardando...'
      ) : (
        <>
          <CheckIcon className="h-4 w-4" />
          Anadir a mi perfil
        </>
      )}
    </Button>
  );
}
