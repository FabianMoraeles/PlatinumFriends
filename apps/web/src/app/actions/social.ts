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

function fail(error: unknown): ActionState {
  if (error instanceof ApiError) {
    return { status: 'error', message: error.message };
  }
  throw error;
}

// ---------------------------------------------------------------------------
// Amigos
// ---------------------------------------------------------------------------

export async function requestFriendAction(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const token = await requireToken();
  const username = formData.get('username')?.toString().trim().toLowerCase() ?? '';

  if (username.length < 3) {
    return { status: 'error', message: 'Escribe el username de tu amigo' };
  }

  try {
    await api.requestFriend(token, username);
  } catch (error) {
    return fail(error);
  }

  revalidatePath('/circulo');
  return { status: 'success', message: `Solicitud enviada a @${username}` };
}

export async function acceptFriendAction(id: string): Promise<ActionState> {
  const token = await requireToken();

  try {
    await api.acceptFriend(token, id);
  } catch (error) {
    return fail(error);
  }

  revalidatePath('/circulo');
  revalidatePath('/dashboard');
  return { status: 'success', message: 'Ya sois amigos' };
}

export async function removeFriendAction(id: string): Promise<ActionState> {
  const token = await requireToken();

  try {
    await api.removeFriend(token, id);
  } catch (error) {
    return fail(error);
  }

  revalidatePath('/circulo');
  return { status: 'success', message: 'Listo' };
}

// ---------------------------------------------------------------------------
// Circulos
// ---------------------------------------------------------------------------

export async function createCircleAction(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const token = await requireToken();
  const name = formData.get('name')?.toString().trim() ?? '';

  if (name.length < 2) {
    return { status: 'error', message: 'Ponle un nombre al circulo' };
  }

  try {
    await api.createCircle(token, name);
  } catch (error) {
    return fail(error);
  }

  revalidatePath('/circulo');
  return { status: 'success', message: `Circulo "${name}" creado` };
}

export async function addCircleMemberAction(
  circleId: string,
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const token = await requireToken();
  const username = formData.get('username')?.toString().trim().toLowerCase() ?? '';

  if (username.length < 3) {
    return { status: 'error', message: 'Escribe un username' };
  }

  try {
    await api.addCircleMember(token, circleId, username);
  } catch (error) {
    return fail(error);
  }

  revalidatePath(`/circulo/${circleId}`);
  return { status: 'success', message: `@${username} anadido` };
}

export async function leaveCircleAction(circleId: string, userId: string): Promise<ActionState> {
  const token = await requireToken();

  try {
    await api.removeCircleMember(token, circleId, userId);
  } catch (error) {
    return fail(error);
  }

  revalidatePath('/circulo');
  redirect('/circulo');
}
