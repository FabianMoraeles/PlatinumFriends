import { describe, expect, it } from 'vitest';
import {
  buildUsernameSeed,
  normalizeUsername,
  usernameCandidate,
  validateUsername,
} from './username.util';

describe('normalizeUsername', () => {
  it('pasa a minusculas y quita acentos', () => {
    expect(normalizeUsername('Andrés')).toBe('andres');
  });

  it('convierte los separadores de Discord en guion bajo', () => {
    expect(normalizeUsername('diego.gamer')).toBe('diego_gamer');
    expect(normalizeUsername('los pibes')).toBe('los_pibes');
  });

  it('colapsa separadores repetidos y recorta los de los extremos', () => {
    expect(normalizeUsername('__mario---kart__')).toBe('mario_kart');
  });

  it('recorta a la longitud maxima sin dejar un guion bajo final', () => {
    expect(normalizeUsername('a'.repeat(30))).toHaveLength(20);
    expect(normalizeUsername(`${'a'.repeat(19)}_bcd`)).toBe('a'.repeat(19));
  });

  it('devuelve cadena vacia cuando no queda nada utilizable', () => {
    expect(normalizeUsername('!!!')).toBe('');
    expect(normalizeUsername('日本語')).toBe('');
  });
});

describe('buildUsernameSeed', () => {
  it('prefiere el primer candidato valido', () => {
    expect(buildUsernameSeed('diego.gamer', 'Diego')).toBe('diego_gamer');
  });

  it('salta candidatos vacios, nulos o demasiado cortos', () => {
    expect(buildUsernameSeed(null, '!!', undefined, 'Carlos')).toBe('carlos');
  });

  it('salta nombres reservados', () => {
    expect(buildUsernameSeed('admin', 'Mario Bros')).toBe('mario_bros');
  });

  it('cae en un fallback cuando nada sirve', () => {
    expect(buildUsernameSeed('!!!', null)).toBe('player');
  });
});

describe('usernameCandidate', () => {
  it('el primer intento usa la semilla tal cual', () => {
    expect(usernameCandidate('diego', 0)).toBe('diego');
  });

  it('los siguientes intentos anaden un sufijo numerico', () => {
    expect(usernameCandidate('diego', 1)).toBe('diego2');
    expect(usernameCandidate('diego', 2)).toBe('diego3');
  });

  it('nunca supera la longitud maxima', () => {
    const seed = 'a'.repeat(20);
    for (let attempt = 0; attempt < 30; attempt += 1) {
      expect(usernameCandidate(seed, attempt).length).toBeLessThanOrEqual(20);
    }
  });

  it('los candidatos generados siguen siendo validos', () => {
    for (let attempt = 0; attempt < 30; attempt += 1) {
      expect(validateUsername(usernameCandidate('diego', attempt))).toEqual({ valid: true });
    }
  });
});

describe('validateUsername', () => {
  it('acepta un username correcto', () => {
    expect(validateUsername('diego_99')).toEqual({ valid: true });
  });

  it('rechaza mayusculas y caracteres raros', () => {
    expect(validateUsername('Diego')).toMatchObject({ valid: false });
    expect(validateUsername('diego-99')).toMatchObject({ valid: false });
  });

  it('rechaza longitudes fuera de rango', () => {
    expect(validateUsername('ab')).toMatchObject({ valid: false });
    expect(validateUsername('a'.repeat(21))).toMatchObject({ valid: false });
  });

  it('rechaza nombres reservados que chocarian con rutas', () => {
    expect(validateUsername('settings')).toMatchObject({ valid: false });
    expect(validateUsername('login')).toMatchObject({ valid: false });
  });
});
