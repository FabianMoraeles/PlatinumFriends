'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { z } from 'zod';
import type { CompletionType, GameSummary, PlatformSlug } from '@gc/types';
import { auth } from '@/auth';
import { api, ApiError } from '@/lib/api';
import type { ActionState } from '@/lib/action-state';

const PLATFORMS = ['steam', 'playstation', 'xbox', 'nintendo', 'pc', 'other'] as const;
const COMPLETION_TYPES = ['STORY', 'PLATFORM_100_PERCENT', 'PLATINUM', 'CUSTOM'] as const;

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

function refreshGameViews() {
  revalidatePath('/dashboard');
  revalidatePath('/juegos');
  revalidatePath('/metas');
}

// ---------------------------------------------------------------------------
// Alta manual de juegos
// ---------------------------------------------------------------------------

const addGameSchema = z.object({
  gameId: z.string().optional(),
  gameName: z.string().trim().min(1, 'Escribe el nombre del juego').max(160).optional(),
  platformSlug: z.enum(PLATFORMS),
  hours: z.coerce.number().min(0).max(20000).optional(),
  completed: z.boolean(),
  completedAt: z.string().optional(),
  completionType: z.enum(COMPLETION_TYPES).optional(),
  completionCriteria: z.string().trim().max(200).optional(),
  notes: z.string().trim().max(500).optional(),
});

export async function addGameAction(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const token = await requireToken();

  const parsed = addGameSchema.safeParse({
    gameId: formData.get('gameId')?.toString() || undefined,
    gameName: formData.get('gameName')?.toString() || undefined,
    platformSlug: formData.get('platformSlug')?.toString(),
    hours: formData.get('hours')?.toString() || undefined,
    completed: formData.get('completed') === 'on',
    completedAt: formData.get('completedAt')?.toString() || undefined,
    completionType: formData.get('completionType')?.toString() || undefined,
    completionCriteria: formData.get('completionCriteria')?.toString() || undefined,
    notes: formData.get('notes')?.toString() || undefined,
  });

  if (!parsed.success) {
    return { status: 'error', message: parsed.error.issues[0]?.message ?? 'Revisa los datos' };
  }

  const data = parsed.data;
  if (!data.gameId && !data.gameName) {
    return { status: 'error', message: 'Elige un juego del catalogo o escribe su nombre' };
  }

  try {
    await api.addGame(token, {
      gameId: data.gameId,
      gameName: data.gameId ? undefined : data.gameName,
      platformSlug: data.platformSlug as PlatformSlug,
      // El formulario pide horas porque es lo natural; el dominio guarda minutos.
      playtimeMinutes: data.hours !== undefined ? Math.round(data.hours * 60) : undefined,
      completed: data.completed,
      completedAt: data.completed && data.completedAt ? isoDate(data.completedAt) : undefined,
      completionType: data.completed ? (data.completionType as CompletionType) : undefined,
      completionCriteria: data.completionCriteria || undefined,
      notes: data.notes || undefined,
    });
  } catch (error) {
    return fail(error);
  }

  refreshGameViews();
  redirect('/juegos');
}

export async function searchGamesAction(query: string): Promise<GameSummary[]> {
  if (query.trim().length < 2) return [];

  try {
    return await api.searchGames(query);
  } catch {
    return [];
  }
}

// ---------------------------------------------------------------------------
// Edicion desde la ficha
// ---------------------------------------------------------------------------

export async function toggleCompletedAction(
  userGameId: string,
  completed: boolean,
): Promise<ActionState> {
  const token = await requireToken();

  try {
    await api.updateGame(token, userGameId, { completed });
  } catch (error) {
    return fail(error);
  }

  refreshGameViews();
  revalidatePath(`/juegos/${userGameId}`);
  return { status: 'success', message: completed ? 'Marcado como completado' : 'Desmarcado' };
}

const editGameSchema = z.object({
  hours: z.coerce.number().min(0).max(20000).optional(),
  completionCriteria: z.string().trim().max(200).optional(),
  notes: z.string().trim().max(500).optional(),
});

export async function updateGameAction(
  userGameId: string,
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const token = await requireToken();

  const parsed = editGameSchema.safeParse({
    hours: formData.get('hours')?.toString() || undefined,
    completionCriteria: formData.get('completionCriteria')?.toString() ?? '',
    notes: formData.get('notes')?.toString() ?? '',
  });

  if (!parsed.success) {
    return { status: 'error', message: parsed.error.issues[0]?.message ?? 'Revisa los datos' };
  }

  try {
    await api.updateGame(token, userGameId, {
      playtimeMinutes:
        parsed.data.hours !== undefined ? Math.round(parsed.data.hours * 60) : undefined,
      completionCriteria: parsed.data.completionCriteria || null,
      notes: parsed.data.notes || null,
    });
  } catch (error) {
    return fail(error);
  }

  refreshGameViews();
  revalidatePath(`/juegos/${userGameId}`);
  return { status: 'success', message: 'Guardado' };
}

export async function removeGameAction(userGameId: string): Promise<ActionState> {
  const token = await requireToken();

  try {
    await api.removeGame(token, userGameId);
  } catch (error) {
    return fail(error);
  }

  refreshGameViews();
  redirect('/juegos');
}

function isoDate(value: string): string {
  // El input date da "2026-05-01"; la API espera ISO completo.
  const date = new Date(`${value}T12:00:00.000Z`);
  return Number.isNaN(date.getTime()) ? new Date().toISOString() : date.toISOString();
}
