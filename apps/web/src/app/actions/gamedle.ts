'use server';

import type { GamedleGuessResult } from '@gc/types';
import { auth } from '@/auth';
import { api, ApiError } from '@/lib/api';
import type { ActionState } from '@/lib/action-state';

export interface GamedleGuessState extends ActionState {
  result?: GamedleGuessResult;
}

/**
 * El progreso de la partida vive solo en el navegador (localStorage): esta
 * accion es un oraculo sin estado, no sabe cuantos intentos llevaste salvo
 * por el numero que le mandas.
 */
export async function gamedleGuessAction(guess: string, attemptNumber: number): Promise<GamedleGuessState> {
  const session = await auth();
  if (!session?.accessToken) {
    return { status: 'error', message: 'Tu sesion expiro. Recarga la pagina.' };
  }

  try {
    const result = await api.gamedleGuess(session.accessToken, guess, attemptNumber);
    return { status: 'success', result };
  } catch (error) {
    if (error instanceof ApiError) {
      return { status: 'error', message: error.message };
    }
    throw error;
  }
}
