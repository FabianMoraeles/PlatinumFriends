'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import type { SyncablePlatform } from '@gc/types';
import { auth } from '@/auth';
import { api, ApiError } from '@/lib/api';
import { toSyncState, type SyncState } from '@/lib/sync-state';

/**
 * Sincronizar tarda minutos, asi que la API lo hace por su cuenta: una accion
 * lo lanza y otra pregunta como va. En las dos, null es "sigue en marcha".
 */

const PLATFORMS: readonly string[] = ['steam', 'playstation'] satisfies SyncablePlatform[];

async function requireToken(platform: SyncablePlatform): Promise<string> {
  // El argumento llega del navegador: el tipo no garantiza nada.
  if (!PLATFORMS.includes(platform)) {
    throw new Error('Plataforma no valida');
  }

  const session = await auth();
  if (!session?.accessToken) {
    redirect('/login');
  }
  return session.accessToken;
}

export async function startSyncAction(platform: SyncablePlatform): Promise<SyncState | null> {
  const token = await requireToken(platform);

  try {
    await api.startSync(token, platform);
    return null;
  } catch (error) {
    if (error instanceof ApiError) {
      return { status: 'error', message: error.message };
    }
    throw error;
  }
}

export async function checkSyncAction(platform: SyncablePlatform): Promise<SyncState | null> {
  const token = await requireToken(platform);
  const progress = await api.syncProgress(token, platform);
  if (progress.status === 'RUNNING') return null;

  for (const path of ['/settings/integrations', '/juegos', '/dashboard', '/metas', '/estadisticas']) {
    revalidatePath(path);
  }

  switch (progress.status) {
    case 'DONE':
      return toSyncState(progress.result);
    case 'FAILED':
      return { status: 'error', message: progress.message };
    case 'IDLE':
      return {
        status: 'error',
        message: 'La sincronizacion se corto a medias. Vuelve a lanzarla y seguira donde se quedo.',
      };
  }
}
