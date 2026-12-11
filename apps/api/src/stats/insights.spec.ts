import { describe, expect, it } from 'vitest';
import type { InsightsFilters } from '@gc/types';
import { buildInsights, type InsightsUnlock, type InsightsUserGame } from './insights';

const NOW = new Date('2026-12-09T18:00:00Z'); // Miercoles.

function game(id: string, overrides: Partial<InsightsUserGame> = {}): InsightsUserGame {
  return {
    id: `ug-${id}`,
    gameId: id,
    name: id,
    coverUrl: null,
    platform: { slug: 'steam', name: 'Steam' },
    playtimeMinutes: 60,
    achievementsUnlocked: 1,
    achievementsTotal: 10,
    completionPercentage: 10,
    completed: false,
    completedAt: null,
    ...overrides,
  };
}

function unlock(gameId: string, at: string | null, overrides: Partial<InsightsUnlock> = {}): InsightsUnlock {
  return {
    gameId,
    platform: 'steam',
    name: 'Logro',
    tier: null,
    globalPercentage: null,
    unlockedAt: at ? new Date(at) : null,
    ...overrides,
  };
}

function run(games: InsightsUserGame[], unlocks: InsightsUnlock[], filters: InsightsFilters = {}) {
  return buildInsights(games, unlocks, filters, NOW);
}

describe('zona horaria', () => {
  it('el dia y la hora son los del usuario, no los del servidor', () => {
    // Las 03:30 UTC del jueves son las 21:30 del miercoles en Guatemala.
    const { activity } = run([game('a')], [unlock('a', '2026-12-03T03:30:00Z')], {
      timeZone: 'America/Guatemala',
    });

    expect(activity.bestDay?.date).toBe('2026-12-02');
    expect(activity.byHour[21]).toBe(1);
    expect(activity.byWeekday).toEqual([0, 0, 1, 0, 0, 0, 0]);
  });
});

describe('periodo', () => {
  const games = [
    game('viejo', { completed: true, completedAt: new Date('2024-05-01T12:00:00Z') }),
    game('nuevo'),
  ];
  const unlocks = [
    unlock('viejo', '2024-05-01T12:00:00Z'),
    unlock('nuevo', '2026-12-08T12:00:00Z'),
    unlock('nuevo', '2026-12-09T12:00:00Z'),
    unlock('nuevo', null),
  ];

  it('sin periodo cuenta todo, incluidos los logros sin fecha', () => {
    const { activity, library } = run(games, unlocks);

    expect(activity).toMatchObject({ achievements: 4, games: 2, activeDays: 3, completedGames: 1 });
    expect(activity.timeline).toMatchObject({
      unit: 'year',
      points: [
        { start: '2024-01-01', achievements: 1, completedGames: 1 },
        { start: '2025-01-01', achievements: 0 },
        { start: '2026-01-01', achievements: 2 },
      ],
    });
    expect(library?.games).toBe(2);
  });

  it('30 dias son 30 barras que acaban hoy', () => {
    const { activity, library } = run(games, unlocks, { period: '30d' });

    expect(activity).toMatchObject({ achievements: 2, games: 1, longestStreak: 2, completedGames: 0 });
    expect(activity.timeline.points).toHaveLength(30);
    expect(activity.timeline.points.at(-1)).toMatchObject({ start: '2026-12-09', achievements: 1 });
    // Las horas no tienen fecha, asi que no se pueden recortar a un periodo.
    expect(library).toBeNull();
  });

  it('90 dias son semanas enteras de lunes a domingo', () => {
    const { points } = run(games, unlocks, { period: '90d' }).activity.timeline;

    expect(points).toHaveLength(13);
    expect(points.at(-1)).toMatchObject({ start: '2026-12-07', achievements: 2 });
  });

  it('un año pasado son sus doce meses; el actual llega hasta hoy', () => {
    expect(run(games, unlocks, { period: '2024' }).activity).toMatchObject({
      achievements: 1,
      completedGames: 1,
    });
    expect(run(games, unlocks, { period: '2024' }).activity.timeline.points).toHaveLength(12);
    expect(run(games, unlocks, { period: '12m' }).activity.timeline.points).toHaveLength(12);
  });

  it('los años disponibles no dependen del filtro puesto', () => {
    expect(run(games, unlocks, { period: '30d' }).available.years).toEqual([2026, 2024]);
  });
});

describe('plataforma y estado', () => {
  const psn = { slug: 'playstation' as const, name: 'PlayStation' };
  const games = [
    game('a', { completed: true, completedAt: new Date('2026-01-01T12:00:00Z'), completionPercentage: 100 }),
    game('b', { playtimeMinutes: 600, completionPercentage: 80 }),
    game('c', { playtimeMinutes: 0, achievementsUnlocked: 0, completionPercentage: 0 }),
    // El mismo juego en dos plataformas no mezcla sus logros.
    game('a', { id: 'ug-a-psn', platform: psn }),
  ];
  const unlocks = [
    unlock('a', '2026-01-01T12:00:00Z'),
    unlock('b', '2026-02-01T12:00:00Z'),
    unlock('a', '2026-03-01T12:00:00Z', { platform: 'playstation', tier: 'GOLD', globalPercentage: 3 }),
  ];

  it('filtra por plataforma', () => {
    const { activity, library } = run(games, unlocks, { platform: 'playstation' });

    expect(library?.games).toBe(1);
    expect(activity.trophies).toEqual({ BRONZE: 0, SILVER: 0, GOLD: 1, PLATINUM: 0 });
    expect(activity.rarest).toMatchObject([{ userGameId: 'ug-a-psn', globalPercentage: 3 }]);
  });

  it('filtra por estado', () => {
    expect(run(games, unlocks, { status: 'completed' }).library?.mostPlayed).toHaveLength(1);
    expect(run(games, unlocks, { status: 'in_progress' }).activity.achievements).toBe(2);
    expect(run(games, unlocks, { status: 'not_started' })).toMatchObject({
      activity: { achievements: 0, bestDay: null },
      library: { games: 1, mostPlayed: [] },
    });
  });

  it('reparte los juegos por avance y ordena los mas jugados', () => {
    const { library } = run(games, unlocks);

    expect(library?.progress).toEqual([1, 1, 0, 0, 1, 1]);
    expect(library?.mostPlayed[0]).toMatchObject({ userGameId: 'ug-b', value: 600 });
  });
});

it('una cuenta vacia no falla', () => {
  expect(run([], [])).toMatchObject({
    available: { years: [], platforms: [] },
    activity: { achievements: 0, longestStreak: 0, timeline: { points: [] } },
  });
});
