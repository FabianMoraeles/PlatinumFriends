import { createHmac } from 'node:crypto';

/** Sin 0/O ni 1/I/L: el codigo se copia a mano desde otra pantalla. */
const ALPHABET = '23456789ABCDEFGHJKMNPQRSTUVWXYZ';
const CODE_LENGTH = 8;

/**
 * Codigo que el usuario pega en su "Acerca de mi" de PSN.
 *
 * Se deriva del usuario y de la cuenta, asi que no hay que guardarlo: pedirlo
 * otra vez da el mismo, y el de una persona no le sirve a otra para quedarse
 * con esa cuenta.
 */
export function verificationCode(secret: string, userId: string, accountId: string): string {
  const digest = createHmac('sha256', secret)
    .update(`psn-verification:${userId}:${accountId}`)
    .digest();

  const chars = Array.from(
    digest.subarray(0, CODE_LENGTH),
    (byte) => ALPHABET[byte % ALPHABET.length],
  ).join('');

  return `LOGROS-${chars.slice(0, 4)}-${chars.slice(4)}`;
}

/** Ignora mayusculas, espacios y guiones: al teclear en la consola se pierden facil. */
export function containsCode(text: string, code: string): boolean {
  return normalize(text).includes(normalize(code));
}

function normalize(value: string): string {
  return value.toUpperCase().replace(/[^A-Z0-9]/g, '');
}
