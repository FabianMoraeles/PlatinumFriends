'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import type { PlaystationChallenge } from '@gc/types';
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

function toErrorState(error: unknown): ActionState {
  if (error instanceof ApiError) {
    return { status: 'error', message: error.message };
  }
  throw error;
}

export interface ChallengeState extends ActionState {
  challenge?: PlaystationChallenge;
}

/** Paso 1: busca la cuenta y trae el codigo que hay que pegar en el perfil. */
export async function requestPlaystationCodeAction(onlineId: string): Promise<ChallengeState> {
  const token = await requireToken();

  try {
    return { status: 'success', challenge: await api.playstationChallenge(token, onlineId.trim()) };
  } catch (error) {
    return toErrorState(error);
  }
}

/** Paso 2: comprueba que el codigo este en el perfil y vincula la cuenta. */
export async function connectPlaystationAction(accountId: string): Promise<ActionState> {
  const token = await requireToken();

  try {
    await api.playstationConnect(token, accountId);
  } catch (error) {
    return toErrorState(error);
  }

  revalidatePath('/settings/integrations');
  revalidatePath('/dashboard');
  return {
    status: 'success',
    message: 'Cuenta vinculada. Ya puedes borrar el codigo de tu perfil y sincronizar.',
  };
}

export async function disconnectPlaystationAction(): Promise<ActionState> {
  const token = await requireToken();

  try {
    await api.playstationDisconnect(token);
  } catch (error) {
    return toErrorState(error);
  }

  revalidatePath('/settings/integrations');
  revalidatePath('/dashboard');
  return { status: 'success', message: 'Cuenta de PlayStation desvinculada' };
}
