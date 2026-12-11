import {
  RESERVED_USERNAMES,
  USERNAME_MAX_LENGTH,
  USERNAME_MIN_LENGTH,
  USERNAME_PATTERN,
} from '@gc/types';

const FALLBACK_SEED = 'player';
const reserved = new Set<string>(RESERVED_USERNAMES);

/**
 * Convierte cualquier texto (nombre de Discord, entrada manual) en un username
 * valido de Game Circle: minusculas, sin acentos, solo [a-z0-9_].
 * Devuelve cadena vacia si no queda nada aprovechable.
 */
export function normalizeUsername(input: string): string {
  const withoutAccents = input
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();

  return withoutAccents
    .replace(/[^a-z0-9_]+/g, '_')
    .replace(/_{2,}/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, USERNAME_MAX_LENGTH)
    .replace(/_+$/g, '');
}

/**
 * Semilla a partir de la que se buscara un username libre.
 * Nunca devuelve algo invalido: si el nombre del proveedor no sirve, usa
 * un fallback para que la creacion del perfil no pueda fallar.
 */
export function buildUsernameSeed(...candidates: Array<string | null | undefined>): string {
  for (const candidate of candidates) {
    if (!candidate) continue;
    const normalized = normalizeUsername(candidate);
    if (normalized.length >= USERNAME_MIN_LENGTH && !reserved.has(normalized)) {
      return normalized;
    }
  }
  return FALLBACK_SEED;
}

/**
 * Variantes sucesivas de una semilla cuando el username ya esta ocupado.
 * attempt 0 devuelve la semilla tal cual.
 */
export function usernameCandidate(seed: string, attempt: number): string {
  if (attempt === 0) {
    return seed;
  }

  const suffix = attempt <= 20 ? String(attempt + 1) : String(Math.floor(Math.random() * 100000));
  const room = USERNAME_MAX_LENGTH - suffix.length;
  const base = seed.slice(0, room).replace(/_+$/g, '') || FALLBACK_SEED.slice(0, room);

  return `${base}${suffix}`;
}

export type UsernameValidation = { valid: true } | { valid: false; reason: string };

/** Valida un username elegido por el usuario. Misma regla en cliente y servidor. */
export function validateUsername(username: string): UsernameValidation {
  if (username.length < USERNAME_MIN_LENGTH) {
    return { valid: false, reason: `Debe tener al menos ${USERNAME_MIN_LENGTH} caracteres` };
  }
  if (username.length > USERNAME_MAX_LENGTH) {
    return { valid: false, reason: `No puede superar los ${USERNAME_MAX_LENGTH} caracteres` };
  }
  if (!USERNAME_PATTERN.test(username)) {
    return { valid: false, reason: 'Solo se permiten minusculas, numeros y guion bajo' };
  }
  if (reserved.has(username)) {
    return { valid: false, reason: 'Ese nombre esta reservado' };
  }
  return { valid: true };
}
