import { describe, expect, it } from 'vitest';
import type { TitleThinTrophy, TrophyTitle, UserThinTrophy } from 'psn-api';
import { mapPlaytimes, mapTitle, mapTrophies, parseExternalGameId } from './psn.mapper';

const title = {
  npServiceName: 'trophy2',
  npCommunicationId: 'NPWR22810_00',
  trophyTitleName: ' Astro Bot ',
  trophyTitleIconUrl: 'http://image.api.playstation.com/icon.png',
  definedTrophies: { bronze: 30, silver: 10, gold: 4, platinum: 1 },
  earnedTrophies: { bronze: 5, silver: 1, gold: 0, platinum: 0 },
} as TrophyTitle;

describe('mapPlaytimes', () => {
  const sets = new Map([
    ['PPSA1', 'trophy2:A'],
    ['CUSA1', 'trophy2:A'],
    ['CUSA2', 'trophy:B'],
    ['CUSA3', 'trophy:C'],
  ]);

  it('suma las versiones que comparten lista de trofeos', () => {
    const playtimes = mapPlaytimes(
      [
        { titleId: 'PPSA1', playDuration: 'PT24H53M18S' },
        { titleId: 'CUSA1', playDuration: 'PT1H6M42S' },
        { titleId: 'CUSA2', playDuration: 'P1DT2H' },
      ],
      sets,
    );

    expect([...playtimes]).toEqual([
      ['trophy2:A', 26 * 60],
      ['trophy:B', 26 * 60],
    ]);
  });

  it('omite lo que no llega al minuto, no se entiende o no tiene trofeos', () => {
    const playtimes = mapPlaytimes(
      [
        { titleId: 'CUSA2', playDuration: 'PT39S' },
        { titleId: 'CUSA3', playDuration: 'mucho' },
        { titleId: 'CUSA9', playDuration: 'PT5H' },
      ],
      sets,
    );

    expect(playtimes.size).toBe(0);
  });
});

describe('mapTitle', () => {
  it('cuenta los trofeos de todas las categorias', () => {
    expect(mapTitle(title).tally).toEqual({ unlocked: 6, total: 45 });
  });

  it('pone las horas si las hay y no se las inventa', () => {
    expect(mapTitle(title, new Map([['trophy2:NPWR22810_00', 90]])).playtimeMinutes).toBe(90);
    expect(mapTitle(title).playtimeMinutes).toBeNull();
  });

  it('limpia el nombre y sirve la portada por https', () => {
    expect(mapTitle(title)).toMatchObject({
      name: 'Astro Bot',
      coverUrl: 'https://image.api.playstation.com/icon.png',
    });
  });

  it('el id externo conserva si es de PS5 o anterior', () => {
    expect(parseExternalGameId(mapTitle(title).externalGameId)).toEqual({
      npServiceName: 'trophy2',
      npCommunicationId: 'NPWR22810_00',
    });
    expect(parseExternalGameId('trophy:NPWR00001_00')?.npServiceName).toBe('trophy');
    expect(parseExternalGameId('NPWR00001_00')).toBeNull();
  });
});

describe('mapTrophies', () => {
  const catalog: TitleThinTrophy[] = [
    { trophyId: 0, trophyHidden: false, trophyType: 'platinum', trophyName: 'Todo', trophyDetail: 'Consiguelo todo' },
    { trophyId: 1, trophyHidden: true, trophyType: 'bronze' },
  ];
  const earned: UserThinTrophy[] = [
    // A proposito en otro orden que el catalogo.
    { trophyId: 1, trophyHidden: true, trophyType: 'bronze', earned: false, trophyEarnedRate: '55.2' },
    {
      trophyId: 0,
      trophyHidden: false,
      trophyType: 'platinum',
      earned: true,
      earnedDateTime: '2026-03-01T10:00:00Z',
      trophyEarnedRate: '2.1',
    },
  ];

  it('une el catalogo con el progreso por id', () => {
    const [platinum, bronze] = mapTrophies(catalog, earned);

    expect(platinum).toMatchObject({
      externalAchievementId: '0',
      name: 'Todo',
      tier: 'PLATINUM',
      globalPercentage: 2.1,
      unlocked: true,
      unlockedAt: new Date('2026-03-01T10:00:00Z'),
    });
    expect(bronze).toMatchObject({ tier: 'BRONZE', unlocked: false, unlockedAt: null });
  });

  it('un trofeo secreto sin nombre no rompe nada', () => {
    expect(mapTrophies(catalog, earned)[1].name).toBe('Trofeo oculto');
  });

  it('sin progreso todo queda pendiente', () => {
    const trophies = mapTrophies(catalog, []);

    expect(trophies.every((trophy) => !trophy.unlocked)).toBe(true);
    expect(trophies[0].globalPercentage).toBeNull();
  });
});
