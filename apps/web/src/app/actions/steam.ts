'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { auth } from '@/auth';
import { api, ApiError } from '@/lib/api';
import type { ActionState } from '@/lib/action-state';

async function requireToken(): Promise<string> {
  const session = await auth();
  if (!session?.accessToken) {
    redirect('/login');
  }
  return session.accessToken;
}

/** Pide la URL de Steam al backend y manda alli al navegador. */
export async function connectSteamAction(): Promise<void> {
  const token = await requireToken();
  const { url } = await api.steamConnectUrl(token);
  redirect(url);
}

export async function disconnectSteamAction(): Promise<ActionState> {
  const token = await requireToken();

  try {
    await api.steamDisconnect(token);
  } catch (error) {
    if (error instanceof ApiError) {
      return { status: 'error', message: error.message };
    }
    throw error;
  }

  revalidatePath('/settings/integrations');
  return { status: 'success', message: 'Cuenta de Steam desvinculada' };
}

export interface TrackGameState extends ActionState {
  userGameId?: string;
}

/**
 * Anade un juego por appId aunque Steam no lo liste en la biblioteca del
 * usuario: pasa con prestamos de Family Sharing activos que GetOwnedGames a
 * veces no refleja. A diferencia del alta manual, si trae logros reales.
 */
export async function trackSteamGameAction(
  _prev: TrackGameState,
  formData: FormData,
): Promise<TrackGameState> {
  const token = await requireToken();
  const input = String(formData.get('input') ?? '').trim();

  if (!input) {
    return { status: 'error', message: 'Pega el ID o el enlace de la tienda de Steam del juego' };
  }

  try {
    const result = await api.steamTrackGame(token, input);
    revalidatePath('/juegos');
    revalidatePath('/dashboard');
    return { status: 'success', message: `"${result.name}" anadido con sus logros`, userGameId: result.userGameId };
  } catch (error) {
    if (error instanceof ApiError) {
      return { status: 'error', message: error.message };
    }
    throw error;
  }
}
