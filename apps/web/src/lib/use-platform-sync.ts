'use client';

import { useEffect, useState } from 'react';
import type { SyncablePlatform } from '@gc/types';
import { checkSyncAction, startSyncAction } from '@/app/actions/sync';
import type { SyncState } from '@/lib/sync-state';

const POLL_MS = 3_000;
/** Un tropiezo de la red no es el final; varios seguidos, si. */
const MAX_FAILED_CHECKS = 5;

/**
 * Lanza la sincronizacion de una plataforma y pregunta como va hasta que acaba.
 * Si ya estaba en marcha al abrir la pagina, se engancha a ella.
 */
export function usePlatformSync(platform: SyncablePlatform, alreadyRunning: boolean) {
  const [running, setRunning] = useState(alreadyRunning);
  const [sync, setSync] = useState<SyncState | null>(null);

  useEffect(() => {
    if (!running) return;

    let failed = 0;
    let timer: ReturnType<typeof setTimeout>;
    let cancelled = false;

    function finish(state: SyncState) {
      setSync(state);
      setRunning(false);
    }

    async function check() {
      try {
        const state = await checkSyncAction(platform);
        if (cancelled) return;
        if (state) return finish(state);
        failed = 0;
      } catch {
        if (cancelled) return;
        failed += 1;
        if (failed >= MAX_FAILED_CHECKS) {
          return finish({
            status: 'error',
            message: 'Perdimos la conexion. Recarga la pagina para ver como quedo.',
          });
        }
      }
      timer = setTimeout(check, POLL_MS);
    }

    timer = setTimeout(check, POLL_MS);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [platform, running]);

  async function start() {
    setSync(null);
    const refused = await startSyncAction(platform);
    if (refused) setSync(refused);
    else setRunning(true);
  }

  return { running, sync, start, clear: () => setSync(null) };
}
