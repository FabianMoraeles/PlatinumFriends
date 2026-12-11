'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { z } from 'zod';
import {
  THEME_KEYS,
  USERNAME_MAX_LENGTH,
  USERNAME_MIN_LENGTH,
  USERNAME_PATTERN,
  type ThemeKey,
  type UpdateProfilePayload,
} from '@gc/types';
import { auth } from '@/auth';
import { api, ApiError } from '@/lib/api';
import type { ProfileFormState } from '@/lib/profile-form-state';

const profileSchema = z.object({
  username: z
    .string()
    .trim()
    .toLowerCase()
    .min(USERNAME_MIN_LENGTH, `Minimo ${USERNAME_MIN_LENGTH} caracteres`)
    .max(USERNAME_MAX_LENGTH, `Maximo ${USERNAME_MAX_LENGTH} caracteres`)
    .regex(USERNAME_PATTERN, 'Solo minusculas, numeros y guion bajo'),
  displayName: z
    .string()
    .trim()
    .min(1, 'Escribe como quieres que te vean')
    .max(60, 'Maximo 60 caracteres'),
  bio: z.string().trim().max(280, 'Maximo 280 caracteres').optional(),
  theme: z
    .string()
    .refine((value) => (THEME_KEYS as readonly string[]).includes(value), 'Estilo invalido'),
});

async function submitProfile(
  formData: FormData,
  { completeOnboarding }: { completeOnboarding: boolean },
): Promise<ProfileFormState> {
  const session = await auth();
  if (!session?.accessToken) {
    redirect('/login');
  }

  const parsed = profileSchema.safeParse({
    username: formData.get('username') ?? '',
    displayName: formData.get('displayName') ?? '',
    bio: formData.get('bio') ?? '',
    theme: formData.get('theme') ?? '',
  });

  if (!parsed.success) {
    const fieldErrors: ProfileFormState['fieldErrors'] = {};
    for (const issue of parsed.error.issues) {
      const field = issue.path[0];
      if (field === 'username' || field === 'displayName' || field === 'bio' || field === 'theme') {
        fieldErrors[field] ??= issue.message;
      }
    }
    return { status: 'error', message: 'Revisa los campos marcados.', fieldErrors };
  }

  const payload: UpdateProfilePayload = {
    username: parsed.data.username,
    displayName: parsed.data.displayName,
    bio: parsed.data.bio || null,
    theme: parsed.data.theme as ThemeKey,
    ...(completeOnboarding ? { completeOnboarding: true } : {}),
  };

  try {
    await api.updateProfile(session.accessToken, payload);
  } catch (error) {
    if (error instanceof ApiError && error.status === 409) {
      return {
        status: 'error',
        message: 'Ese username ya esta ocupado, prueba con otro.',
        fieldErrors: { username: 'Ya esta en uso' },
      };
    }
    if (error instanceof ApiError) {
      return { status: 'error', message: error.message };
    }
    throw error;
  }

  revalidatePath('/dashboard');
  revalidatePath('/settings/profile');
  return { status: 'success', message: 'Perfil actualizado.' };
}

/** Primer guardado: confirma el perfil y manda al dashboard. */
export async function completeOnboardingAction(
  _prevState: ProfileFormState,
  formData: FormData,
): Promise<ProfileFormState> {
  const result = await submitProfile(formData, { completeOnboarding: true });
  if (result.status === 'error') {
    return result;
  }
  redirect('/dashboard');
}

/** Ediciones posteriores desde ajustes. */
export async function updateProfileAction(
  _prevState: ProfileFormState,
  formData: FormData,
): Promise<ProfileFormState> {
  return submitProfile(formData, { completeOnboarding: false });
}

/** Consulta en vivo mientras el usuario escribe su username. */
export async function checkUsernameAction(
  username: string,
): Promise<{ available: boolean; reason?: string }> {
  const session = await auth();
  if (!session?.accessToken) {
    return { available: false, reason: 'Sesion expirada' };
  }

  try {
    const result = await api.checkUsername(session.accessToken, username);
    return { available: result.available, reason: result.reason };
  } catch {
    return { available: false, reason: 'No se pudo comprobar ahora mismo' };
  }
}
