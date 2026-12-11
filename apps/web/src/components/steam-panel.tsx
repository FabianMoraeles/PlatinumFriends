'use client';

import { useActionState, useTransition } from 'react';
import type { SteamConnection } from '@gc/types';
import {
  connectSteamAction,
  disconnectSteamAction,
  trackSteamGameAction,
  type TrackGameState,
} from '@/app/actions/steam';
import { CheckIcon, ExternalIcon, SteamIcon } from '@/components/icons';
import { SyncFacts, SyncReport } from '@/components/platform-sync';
import { Avatar } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { idleState } from '@/lib/action-state';
import { usePlatformSync } from '@/lib/use-platform-sync';

export function SteamPanel({
  connection,
  notice,
}: {
  connection: SteamConnection;
  notice?: string;
}) {
  const [pending, startTransition] = useTransition();
  const { running, sync, start, clear } = usePlatformSync(
    'steam',
    connection.lastSyncStatus === 'RUNNING',
  );
  const busy = pending || running;

  function disconnect() {
    startTransition(async () => {
      await disconnectSteamAction();
      clear();
    });
  }

  return (
    <Card>
      <CardHeader className="pt-6">
        <div className="flex items-start justify-between gap-4">
          <div className="flex items-center gap-3">
            <span className="grid h-10 w-10 place-items-center rounded-field bg-overlay text-ink">
              <SteamIcon className="h-5 w-5" />
            </span>
            <div>
              <CardTitle>Steam</CardTitle>
              <CardDescription>
                Importa tu biblioteca, tus horas y tus logros.
              </CardDescription>
            </div>
          </div>
          <Badge tone={connection.connected ? 'positive' : 'outline'}>
            {connection.connected ? 'Vinculada' : 'Sin vincular'}
          </Badge>
        </div>
      </CardHeader>

      <CardContent className="space-y-4">
        {notice && <Notice notice={notice} />}

        {connection.connected ? (
          <>
            <div className="flex items-center gap-3 rounded-field border border-line bg-raised/60 p-3">
              <Avatar src={connection.avatarUrl} name={connection.username ?? 'Steam'} size={40} />
              <div className="min-w-0 flex-1 text-sm">
                <p className="truncate font-medium text-ink">
                  {connection.username ?? 'Cuenta de Steam'}
                </p>
                <p className="numeric truncate text-xs text-muted">{connection.steamId}</p>
              </div>
              {connection.profileUrl && (
                <a
                  href={connection.profileUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="shrink-0 text-muted transition-colors hover:text-ink"
                  aria-label="Abrir perfil de Steam"
                >
                  <ExternalIcon className="h-4 w-4" />
                </a>
              )}
            </div>

            <SyncFacts
              importedGames={connection.importedGames}
              lastSyncAt={connection.lastSyncAt}
              lastSyncStatus={connection.lastSyncStatus}
            />

            {!connection.apiKeyConfigured && <MissingApiKey />}

            {/* El error de la pasada que se acaba de lanzar ya sale en el informe. */}
            {connection.lastSyncError && !sync && !running && (
              <p className="rounded-field border border-danger/35 bg-danger/10 px-3.5 py-2.5 text-sm text-danger">
                {connection.lastSyncError}
              </p>
            )}

            {sync?.message && <SyncReport sync={sync} />}

            <div className="flex flex-wrap items-center gap-2">
              <Button
                onClick={() => startTransition(start)}
                disabled={busy || !connection.apiKeyConfigured}
              >
                {busy ? 'Sincronizando...' : 'Sincronizar ahora'}
              </Button>
              <Button variant="ghost" size="sm" onClick={disconnect} disabled={busy}>
                Desvincular
              </Button>
            </div>

            {busy && (
              <p className="text-xs leading-relaxed text-muted">
                La primera sincronizacion revisa los logros juego a juego, asi que con una
                biblioteca grande puede tardar varios minutos. Puedes salir de esta pagina: sigue sola.
              </p>
            )}

            <TrackGameForm />
          </>
        ) : (
          <>
            <p className="text-sm leading-relaxed text-muted">
              Te llevamos a Steam para que confirmes que la cuenta es tuya. No pedimos tu
              contrasena: la vinculacion la hace Steam.
            </p>

            {!connection.apiKeyConfigured && <MissingApiKey />}

            <form action={connectSteamAction}>
              <Button type="submit" size="lg" className="w-full sm:w-auto">
                <SteamIcon className="h-[1.125rem] w-[1.125rem]" />
                Vincular con Steam
              </Button>
            </form>

            <p className="text-xs leading-relaxed text-muted">
              Para poder leer tu biblioteca, en Steam tu privacidad de{' '}
              <span className="text-soft">Detalles del juego</span> debe estar en publico.
            </p>
          </>
        )}
      </CardContent>
    </Card>
  );
}

function MissingApiKey() {
  return (
    <div className="space-y-2 rounded-field border border-caution/35 bg-caution/10 p-3.5 text-sm text-caution">
      <p className="font-medium">Falta la Steam API key</p>
      <p className="leading-relaxed text-caution/85">
        Vincular funciona sin ella, pero para importar tu biblioteca hace falta. Consiguela en{' '}
        <a
          href="https://steamcommunity.com/dev/apikey"
          target="_blank"
          rel="noreferrer"
          className="underline underline-offset-4"
        >
          steamcommunity.com/dev/apikey
        </a>{' '}
        y ponla en <code className="rounded bg-canvas/70 px-1 py-0.5 text-xs">STEAM_API_KEY</code>{' '}
        del <code className="rounded bg-canvas/70 px-1 py-0.5 text-xs">.env</code>.
      </p>
    </div>
  );
}

const NOTICES: Record<string, { tone: 'positive' | 'danger'; text: string }> = {
  connected: { tone: 'positive', text: 'Cuenta de Steam vinculada. Ya puedes sincronizar.' },
  expired: { tone: 'danger', text: 'La vinculacion caduco. Vuelve a intentarlo.' },
  taken: { tone: 'danger', text: 'Esa cuenta de Steam ya esta vinculada a otro perfil.' },
  error: { tone: 'danger', text: 'Steam no confirmo la vinculacion. Intentalo otra vez.' },
};

function Notice({ notice }: { notice: string }) {
  const entry = NOTICES[notice];
  if (!entry) return null;

  return (
    <p
      role="status"
      className={
        entry.tone === 'positive'
          ? 'rounded-field border border-positive/35 bg-positive/10 px-3.5 py-2.5 text-sm text-positive'
          : 'rounded-field border border-danger/35 bg-danger/10 px-3.5 py-2.5 text-sm text-danger'
      }
    >
      {entry.text}
    </p>
  );
}

function TrackGameForm() {
  const [state, formAction, isPending] = useActionState<TrackGameState, FormData>(
    trackSteamGameAction,
    idleState,
  );

  return (
    <details className="rounded-field border border-line bg-raised/40 px-3.5 py-3 text-sm">
      <summary className="cursor-pointer select-none font-medium text-soft">
        ¿Falta un juego prestado por tu familia de Steam?
      </summary>

      <div className="mt-3 space-y-2.5">
        <p className="text-xs leading-relaxed text-muted">
          Steam a veces no lista en tu biblioteca juegos prestados por Family Sharing aunque el
          prestamo siga activo. Escribe el nombre del juego (lo buscamos solos), su ID o el enlace
          de la tienda, y traemos sus logros reales, igual que con el resto de tu biblioteca.
        </p>

        <form action={formAction} className="flex gap-2">
          <input
            name="input"
            placeholder="Nombre del juego, ID o enlace de la tienda"
            autoComplete="off"
            required
            className="h-10 w-full min-w-0 rounded-field border border-line bg-canvas/60 px-2.5 text-sm text-ink placeholder:text-muted/70 focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/25"
          />
          <Button type="submit" size="sm" disabled={isPending} className="shrink-0">
            {isPending ? '...' : 'Anadir'}
          </Button>
        </form>

        {state.message && (
          <p
            role="status"
            className={
              state.status === 'error'
                ? 'text-xs text-danger'
                : 'flex items-center gap-1.5 text-xs text-positive'
            }
          >
            {state.status !== 'error' && <CheckIcon className="h-3 w-3" />}
            {state.message}
          </p>
        )}
      </div>
    </details>
  );
}
