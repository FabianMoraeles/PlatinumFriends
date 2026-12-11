import { describe, expect, it } from 'vitest';
import { completionFromAchievements, completionLabel, completionTypeFor } from './completion';

const notCompleted = { completed: false, completedAt: null, completionType: null };

describe('completionFromAchievements', () => {
  it('marca el 100% de logros como completado', () => {
    const result = completionFromAchievements({ unlocked: 42, total: 42 }, 'steam', notCompleted);

    expect(result.completed).toBe(true);
    expect(result.completionPercentage).toBe(100);
    expect(result.completionType).toBe('PLATFORM_100_PERCENT');
  });

  it('no marca como completado si falta un solo logro', () => {
    const result = completionFromAchievements({ unlocked: 41, total: 42 }, 'steam', notCompleted);

    expect(result.completed).toBe(false);
    expect(result.completionPercentage).toBe(97.62);
    expect(result.completionType).toBeNull();
  });

  it('usa la fecha del ultimo logro como fecha de completado', () => {
    const lastUnlockedAt = new Date('2026-03-14T20:00:00.000Z');

    const result = completionFromAchievements(
      { unlocked: 10, total: 10, lastUnlockedAt },
      'steam',
      notCompleted,
    );

    expect(result.completedAt).toEqual(lastUnlockedAt);
  });

  it('conserva la fecha original al resincronizar un juego ya completado', () => {
    const original = new Date('2025-01-01T00:00:00.000Z');

    const result = completionFromAchievements(
      { unlocked: 10, total: 10, lastUnlockedAt: new Date('2026-06-01T00:00:00.000Z') },
      'steam',
      { completed: true, completedAt: original, completionType: 'PLATFORM_100_PERCENT' },
    );

    expect(result.completedAt).toEqual(original);
  });

  it('en PlayStation el completado es un platino', () => {
    const result = completionFromAchievements({ unlocked: 5, total: 5 }, 'playstation', notCompleted);

    expect(result.completionType).toBe('PLATINUM');
  });

  describe('con trofeo de platino', () => {
    const unlockedAt = new Date('2026-04-01T00:00:00.000Z');

    it('manda el platino, aunque queden trofeos de un DLC', () => {
      const result = completionFromAchievements(
        { unlocked: 40, total: 50, platinum: { unlocked: true, unlockedAt } },
        'playstation',
        notCompleted,
      );

      expect(result).toMatchObject({
        completed: true,
        completedAt: unlockedAt,
        completionType: 'PLATINUM',
        completionPercentage: 80,
      });
    });

    it('sin el platino no esta completado', () => {
      const result = completionFromAchievements(
        { unlocked: 49, total: 50, platinum: { unlocked: false, unlockedAt: null } },
        'playstation',
        notCompleted,
      );

      expect(result.completed).toBe(false);
    });

    it('un juego que no trae platino se completa al 100%', () => {
      const result = completionFromAchievements(
        { unlocked: 12, total: 12, platinum: null },
        'playstation',
        notCompleted,
      );

      expect(result.completed).toBe(true);
      expect(result.completionType).toBe('PLATFORM_100_PERCENT');
    });
  });

  describe('juegos sin logros', () => {
    it('no los marca ni los desmarca solo', () => {
      const result = completionFromAchievements({ unlocked: 0, total: 0 }, 'steam', notCompleted);

      expect(result.completed).toBe(false);
      expect(result.completionPercentage).toBe(0);
    });

    it('respeta lo que el usuario marco a mano', () => {
      const completedAt = new Date('2026-02-02T00:00:00.000Z');

      const result = completionFromAchievements({ unlocked: 0, total: 0 }, 'nintendo', {
        completed: true,
        completedAt,
        completionType: 'CUSTOM',
      });

      expect(result.completed).toBe(true);
      expect(result.completedAt).toEqual(completedAt);
      expect(result.completionType).toBe('CUSTOM');
      expect(result.completionPercentage).toBe(100);
    });
  });

  it('descompleta un juego que amplio sus logros con un DLC', () => {
    const result = completionFromAchievements({ unlocked: 42, total: 50 }, 'steam', {
      completed: true,
      completedAt: new Date('2025-01-01T00:00:00.000Z'),
      completionType: 'PLATFORM_100_PERCENT',
    });

    expect(result.completed).toBe(false);
    expect(result.completedAt).toBeNull();
    expect(result.completionType).toBeNull();
    expect(result.completionPercentage).toBe(84);
  });

  it('nunca reporta mas logros conseguidos que totales', () => {
    const result = completionFromAchievements({ unlocked: 99, total: 10 }, 'steam', notCompleted);

    expect(result.achievementsUnlocked).toBe(10);
    expect(result.completionPercentage).toBe(100);
  });

  it('trata los negativos como cero', () => {
    const result = completionFromAchievements({ unlocked: -5, total: 10 }, 'steam', notCompleted);

    expect(result.achievementsUnlocked).toBe(0);
    expect(result.completionPercentage).toBe(0);
  });
});

describe('terminologia por plataforma', () => {
  it('solo PlayStation habla de platino', () => {
    expect(completionTypeFor('playstation')).toBe('PLATINUM');
    expect(completionTypeFor('steam')).toBe('PLATFORM_100_PERCENT');
    expect(completionTypeFor('xbox')).toBe('PLATFORM_100_PERCENT');
    expect(completionTypeFor('nintendo')).toBe('PLATFORM_100_PERCENT');
  });

  it('la etiqueta visible cambia segun la plataforma', () => {
    expect(completionLabel('playstation')).toBe('Platino');
    expect(completionLabel('steam')).toBe('100% de logros');
    expect(completionLabel('nintendo')).toBe('Completado');
  });
});
