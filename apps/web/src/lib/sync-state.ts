import type { PlatformSyncResult } from '@gc/types';
import type { ActionState } from '@/lib/action-state';

/** Resultado de sincronizar cualquier plataforma, listo para pintarlo. */
export interface SyncState extends ActionState {
  result?: PlatformSyncResult;
}

export function toSyncState(result: PlatformSyncResult): SyncState {
  return {
    status: result.failures > 0 || result.pending > 0 ? 'error' : 'success',
    message: summarize(result),
    result,
  };
}

function summarize(result: PlatformSyncResult): string {
  const parts: string[] = [];

  if (result.gamesImported > 0) parts.push(`${result.gamesImported} juegos nuevos`);
  if (result.gamesUpdated > 0) parts.push(`${result.gamesUpdated} actualizados`);
  if (result.achievementsChecked > 0) parts.push(`${result.achievementsChecked} con logros revisados`);
  if (result.newlyCompleted.length > 0) parts.push(`${result.newlyCompleted.length} completados`);
  if (result.failures > 0) parts.push(`${result.failures} sin poder leerse`);
  if (result.pending > 0) {
    parts.push(
      `${result.pending} por revisar: llegamos al limite de peticiones, sincroniza otra vez en 15 minutos`,
    );
  }

  return parts.length > 0 ? parts.join(' - ') : 'Todo estaba al dia.';
}
