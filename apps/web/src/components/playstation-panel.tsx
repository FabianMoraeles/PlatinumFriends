'use client';

import { useState, useTransition, type FormEvent } from 'react';
import type { PlaystationChallenge, PlaystationConnection } from '@gc/types';
import {
  connectPlaystationAction,
  disconnectPlaystationAction,
  requestPlaystationCodeAction,
} from '@/app/actions/playstation';
import { PlaystationIcon } from '@/components/icons';
import { SyncFacts, SyncReport } from '@/components/platform-sync';
import { Avatar } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { FieldHint, FieldLabel, Input } from '@/components/ui/input';
import type { ActionState } from '@/lib/action-state';
import { usePlatformSync } from '@/lib/use-platform-sync';

export function PlaystationPanel({ connection }: { connection: PlaystationConnection }) {
  const [notice, setNotice] = useState<ActionState | null>(null);

  return (
    <Card>
      <CardHeader className="pt-6">
        <div className="flex items-start justify-between gap-4">
          <div className="flex items-center gap-3">
            <span className="grid h-10 w-10 place-items-center rounded-field bg-overlay text-ink">
              <PlaystationIcon className="h-5 w-5" />
            </span>
            <div>
              <CardTitle>PlayStation</CardTitle>
              <CardDescription>Importa tus juegos, tus trofeos y tus platinos.</CardDescription>
            </div>
          </div>
          <Badge tone={connection.connected ? 'positive' : 'outline'}>
            {connection.connected ? 'Vinculada' : 'Sin vincular'}
          </Badge>
        </div>
      </CardHeader>

      <CardContent className="space-y-4">
        {!connection.serviceConfigured && <MissingService />}
        {notice?.message && <Message state={notice} />}

        {connection.connected ? (
          <ConnectedAccount connection={connection} onNotice={setNotice} />
        ) : (
          <LinkAccount disabled={!connection.serviceConfigured} onNotice={setNotice} />
        )}
      </CardContent>
    </Card>
  );
}

function ConnectedAccount({
  connection,
  onNotice,
}: {
  connection: PlaystationConnection;
  onNotice: (notice: ActionState | null) => void;
}) {
  const [pending, startTransition] = useTransition();
  const { running, sync, start } = usePlatformSync(
    'playstation',
    connection.lastSyncStatus === 'RUNNING',
  );
  const busy = pending || running;

  function runSync() {
    onNotice(null);
    startTransition(start);
  }

  function disconnect() {
    startTransition(async () => onNotice(await disconnectPlaystationAction()));
  }

  return (
    <>
      <AccountRow name={connection.onlineId ?? 'Cuenta de PlayStation'} avatarUrl={connection.avatarUrl} />

      <SyncFacts
        importedGames={connection.importedGames}
        lastSyncAt={connection.lastSyncAt}
        lastSyncStatus={connection.lastSyncStatus}
      />

      {/* El error de la pasada que se acaba de lanzar ya sale en el informe. */}
      {connection.lastSyncError && !sync && !running && (
        <Message state={{ status: 'error', message: connection.lastSyncError }} />
      )}

      {sync?.message && <SyncReport sync={sync} />}

      <div className="flex flex-wrap items-center gap-2">
        <Button onClick={runSync} disabled={busy || !connection.serviceConfigured}>
          {busy ? 'Sincronizando...' : 'Sincronizar ahora'}
        </Button>
        <Button variant="ghost" size="sm" onClick={disconnect} disabled={busy}>
          Desvincular
        </Button>
      </div>

      <p className="text-xs leading-relaxed text-muted">
        La primera vez revisa los trofeos juego a juego y puede tardar varios minutos; puedes
        salir de esta pagina mientras tanto. Si tienes mas de unos 130 juegos, PlayStation nos obliga a hacerlo en varias tandas. Las horas
        solo vienen en los juegos de PS4 y PS5.
      </p>
    </>
  );
}

/** Sony no tiene un "iniciar sesion" para terceros: se demuestra con un codigo en el perfil. */
function LinkAccount({
  disabled,
  onNotice,
}: {
  disabled: boolean;
  onNotice: (notice: ActionState | null) => void;
}) {
  const [pending, startTransition] = useTransition();
  const [onlineId, setOnlineId] = useState('');
  const [challenge, setChallenge] = useState<PlaystationChallenge | null>(null);

  function requestCode(event: FormEvent) {
    event.preventDefault();
    onNotice(null);
    startTransition(async () => {
      const state = await requestPlaystationCodeAction(onlineId);
      if (state.challenge) setChallenge(state.challenge);
      else onNotice(state);
    });
  }

  function verify(accountId: string) {
    onNotice(null);
    startTransition(async () => onNotice(await connectPlaystationAction(accountId)));
  }

  if (!challenge) {
    return (
      <form onSubmit={requestCode} className="space-y-3">
        <div className="space-y-1.5">
          <FieldLabel htmlFor="psn-online-id">Tu ID de PSN</FieldLabel>
          <div className="flex gap-2">
            <Input
              id="psn-online-id"
              value={onlineId}
              onChange={(event) => setOnlineId(event.target.value)}
              placeholder="Como aparece en tu perfil"
              autoComplete="off"
              autoCapitalize="none"
              spellCheck={false}
              minLength={3}
              maxLength={16}
              required
              disabled={disabled || pending}
            />
            <Button type="submit" disabled={disabled || pending} className="shrink-0">
              {pending ? 'Buscando...' : 'Continuar'}
            </Button>
          </div>
        </div>
        <FieldHint>
          Nunca te pediremos tu contrasena de PlayStation. Para poder leer tus trofeos, en la
          privacidad de tu cuenta tienen que estar visibles para{' '}
          <span className="text-soft">Cualquiera</span>.
        </FieldHint>
      </form>
    );
  }

  return (
    <div className="space-y-4">
      <AccountRow name={challenge.onlineId} avatarUrl={challenge.avatarUrl} />

      <ol className="list-decimal space-y-3 pl-5 text-sm leading-relaxed text-soft marker:text-muted">
        <li>
          Copia este codigo:
          <CodeBox code={challenge.code} />
        </li>
        <li>
          En la app de PlayStation o en tu consola, edita tu perfil y pegalo en{' '}
          <span className="font-medium text-ink">Acerca de mi</span>.
        </li>
        <li>Guarda y vuelve aqui. Cuando quede vinculada puedes borrarlo.</li>
      </ol>

      <div className="flex flex-wrap items-center gap-2">
        <Button onClick={() => verify(challenge.accountId)} disabled={pending}>
          {pending ? 'Comprobando...' : 'Ya lo puse, verificar'}
        </Button>
        <Button
          variant="ghost"
          size="sm"
          disabled={pending}
          onClick={() => {
            onNotice(null);
            setChallenge(null);
          }}
        >
          No es mi cuenta
        </Button>
      </div>
    </div>
  );
}

function CodeBox({ code }: { code: string }) {
  const [copied, setCopied] = useState(false);

  async function copy() {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
    } catch {
      // Sin permiso de portapapeles: el codigo se puede seleccionar a mano.
    }
  }

  return (
    <div className="mt-1.5 flex items-center justify-between gap-3 rounded-field border border-line bg-canvas/60 px-3.5 py-2">
      <code className="select-all text-base font-semibold tracking-wider text-ink-strong">{code}</code>
      <Button type="button" variant="ghost" size="sm" onClick={copy}>
        {copied ? 'Copiado' : 'Copiar'}
      </Button>
    </div>
  );
}

function AccountRow({ name, avatarUrl }: { name: string; avatarUrl: string | null }) {
  return (
    <div className="flex items-center gap-3 rounded-field border border-line bg-raised/60 p-3">
      <Avatar src={avatarUrl} name={name} size={40} />
      <p className="min-w-0 flex-1 truncate text-sm font-medium text-ink">{name}</p>
    </div>
  );
}

function Message({ state }: { state: ActionState }) {
  return (
    <p
      role="status"
      className={
        state.status === 'error'
          ? 'rounded-field border border-danger/35 bg-danger/10 px-3.5 py-2.5 text-sm text-danger'
          : 'rounded-field border border-positive/35 bg-positive/10 px-3.5 py-2.5 text-sm text-positive'
      }
    >
      {state.message}
    </p>
  );
}

function MissingService() {
  return (
    <div className="space-y-2 rounded-field border border-caution/35 bg-caution/10 p-3.5 text-sm text-caution">
      <p className="font-medium">Falta conectar el servidor con PlayStation</p>
      <p className="leading-relaxed text-caution/85">
        Quien administra Game Circle tiene que poner{' '}
        <code className="rounded bg-canvas/70 px-1 py-0.5 text-xs">PSN_NPSSO</code> en el{' '}
        <code className="rounded bg-canvas/70 px-1 py-0.5 text-xs">.env</code>. Los pasos estan en
        el README.
      </p>
    </div>
  );
}
