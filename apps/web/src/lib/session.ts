import { redirect } from 'next/navigation';
import type { CurrentUser } from '@gc/types';
import { auth } from '@/auth';
import { api, ApiError } from './api';

/**
 * Perfil del usuario autenticado, leido siempre desde la API para que la
 * pagina refleje los cambios de perfil sin esperar a que rote el token.
 */
export async function getCurrentUser(): Promise<CurrentUser | null> {
  const session = await auth();
  if (!session?.accessToken) {
    return null;
  }

  try {
    return await api.me(session.accessToken);
  } catch (error) {
    if (error instanceof ApiError && (error.status === 401 || error.status === 404)) {
      return null;
    }
    throw error;
  }
}

/** Igual que getCurrentUser, pero exige sesion. Devuelve tambien el token. */
export async function requireUser(): Promise<{ user: CurrentUser; accessToken: string }> {
  const session = await auth();
  if (!session?.accessToken) {
    redirect('/login');
  }

  try {
    const user = await api.me(session.accessToken);
    return { user, accessToken: session.accessToken };
  } catch (error) {
    if (error instanceof ApiError && (error.status === 401 || error.status === 404)) {
      redirect('/login');
    }
    throw error;
  }
}
