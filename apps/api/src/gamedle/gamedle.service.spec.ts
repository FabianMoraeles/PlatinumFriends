import { describe, expect, it, vi } from 'vitest';
import type { GamedleGameFacts } from '@gc/types';
import type { SteamAdapter } from '../integrations/steam/steam.adapter';
import { GAMEDLE_MAX_GUESSES, GamedleService, secretAppIdFor, today } from './gamedle.service';

function facts(overrides: Partial<GamedleGameFacts> & { appId: number; name: string }): GamedleGameFacts {
  return {
    releaseYear: 2020,
    genres: ['Accion'],
    developers: ['Estudio X'],
    publishers: ['Editora X'],
    gameModes: ['Un jugador'],
    esrbRating: 'm',
    platforms: { windows: true, mac: false, linux: false },
    achievementsTotal: 20,
    coverUrl: null,
    ...overrides,
  };
}

function buildService(factsByAppId: Record<number, GamedleGameFacts | null>, searchResult: { appId: number; name: string } | null) {
  const searchGame = vi.fn().mockResolvedValue(searchResult);
  const getGameFacts = vi.fn().mockImplementation(async (appId: number) => factsByAppId[appId] ?? null);

  const steam = { searchGame, getGameFacts } as unknown as SteamAdapter;
  const service = new GamedleService(steam);
  return { service, searchGame, getGameFacts };
}

describe('secretAppIdFor', () => {
  it('siempre resuelve el mismo appid para la misma fecha', () => {
    expect(secretAppIdFor('2026-09-06')).toBe(secretAppIdFor('2026-09-06'));
  });

  it('cambia de un dia a otro (al menos entre fechas suficientemente distintas)', () => {
    const values = new Set(
      Array.from({ length: 10 }, (_, i) => secretAppIdFor(`2026-01-${String(i + 1).padStart(2, '0')}`)),
    );
    expect(values.size).toBeGreaterThan(1);
  });
});

describe('GamedleService', () => {
  it('acierta cuando el appid adivinado es el secreto de hoy', async () => {
    const secretAppId = secretAppIdFor(today());
    const secret = facts({ appId: secretAppId, name: 'El Secreto' });

    const { service } = buildService({ [secretAppId]: secret }, { appId: secretAppId, name: 'El Secreto' });

    const result = await service.guess('El Secreto', 1);

    expect(result.correct).toBe(true);
    expect(result.gameOver).toBe(true);
    expect(result.secretReveal).toEqual({ name: 'El Secreto', coverUrl: null });
  });

  it('no revela el secreto mientras queden intentos y el guess sea incorrecto', async () => {
    const secretAppId = secretAppIdFor(today());
    const secret = facts({ appId: secretAppId, name: 'El Secreto' });
    const guessed = facts({ appId: 999_001, name: 'Otro juego' });

    const { service } = buildService(
      { [secretAppId]: secret, 999_001: guessed },
      { appId: 999_001, name: 'Otro juego' },
    );

    const result = await service.guess('Otro juego', 1);

    expect(result.correct).toBe(false);
    expect(result.gameOver).toBe(false);
    expect(result.secretReveal).toBeNull();
  });

  it('revela el secreto al agotar los intentos aunque el guess sea incorrecto', async () => {
    const secretAppId = secretAppIdFor(today());
    const secret = facts({ appId: secretAppId, name: 'El Secreto' });
    const guessed = facts({ appId: 999_001, name: 'Otro juego' });

    const { service } = buildService(
      { [secretAppId]: secret, 999_001: guessed },
      { appId: 999_001, name: 'Otro juego' },
    );

    const result = await service.guess('Otro juego', GAMEDLE_MAX_GUESSES);

    expect(result.correct).toBe(false);
    expect(result.gameOver).toBe(true);
    expect(result.secretReveal).toEqual({ name: 'El Secreto', coverUrl: null });
  });

  it('compara año, logros, genero, desarrollador y plataformas', async () => {
    const secretAppId = secretAppIdFor(today());
    const secret = facts({
      appId: secretAppId,
      name: 'El Secreto',
      releaseYear: 2022,
      achievementsTotal: 30,
      genres: ['Aventura', 'RPG'],
      developers: ['Estudio B'],
      platforms: { windows: true, mac: true, linux: false },
    });
    const guessed = facts({
      appId: 999_001,
      name: 'Otro juego',
      releaseYear: 2018,
      achievementsTotal: 10,
      genres: ['Accion', 'Aventura'],
      developers: ['Estudio A'],
      platforms: { windows: true, mac: false, linux: false },
    });

    const { service } = buildService(
      { [secretAppId]: secret, 999_001: guessed },
      { appId: 999_001, name: 'Otro juego' },
    );

    const result = await service.guess('Otro juego', 1);

    expect(result.comparison.year).toEqual({ value: 2018, direction: 'up' });
    expect(result.comparison.achievementsTotal).toEqual({ value: 10, direction: 'up' });
    expect(result.comparison.genres.match).toBe('partial');
    expect(result.comparison.developers.match).toBe('none');
    expect(result.comparison.platforms.match).toBe('partial');
  });

  it('compara publicista, modo de juego y clasificacion ESRB', async () => {
    const secretAppId = secretAppIdFor(today());
    const secret = facts({
      appId: secretAppId,
      name: 'El Secreto',
      publishers: ['Editora B'],
      gameModes: ['Un jugador', 'Cooperativo'],
      esrbRating: 'm',
    });
    const guessed = facts({
      appId: 999_001,
      name: 'Otro juego',
      publishers: ['Editora A'],
      gameModes: ['Un jugador'],
      esrbRating: 'e10',
    });

    const { service } = buildService(
      { [secretAppId]: secret, 999_001: guessed },
      { appId: 999_001, name: 'Otro juego' },
    );

    const result = await service.guess('Otro juego', 1);

    expect(result.comparison.publishers.match).toBe('none');
    expect(result.comparison.gameModes.match).toBe('partial');
    expect(result.comparison.esrbRating).toEqual({ value: 'e10', match: 'none' });
  });

  it('trata la clasificacion ESRB como "none" cuando falta en alguno de los dos', async () => {
    const secretAppId = secretAppIdFor(today());
    const secret = facts({ appId: secretAppId, name: 'El Secreto', esrbRating: null });
    const guessed = facts({ appId: 999_001, name: 'Otro juego', esrbRating: 'm' });

    const { service } = buildService(
      { [secretAppId]: secret, 999_001: guessed },
      { appId: 999_001, name: 'Otro juego' },
    );

    const result = await service.guess('Otro juego', 1);

    expect(result.comparison.esrbRating).toEqual({ value: 'm', match: 'none' });
  });

  it('marca año/logros como "equal" cuando coinciden exactamente', async () => {
    const secretAppId = secretAppIdFor(today());
    const secret = facts({ appId: secretAppId, name: 'El Secreto', releaseYear: 2020, achievementsTotal: 20 });
    const guessed = facts({ appId: 999_001, name: 'Otro juego', releaseYear: 2020, achievementsTotal: 20 });

    const { service } = buildService(
      { [secretAppId]: secret, 999_001: guessed },
      { appId: 999_001, name: 'Otro juego' },
    );

    const result = await service.guess('Otro juego', 1);

    expect(result.comparison.year).toEqual({ value: 2020, direction: 'equal' });
    expect(result.comparison.achievementsTotal).toEqual({ value: 20, direction: 'equal' });
  });

  it('rechaza un nombre que no encuentra en Steam', async () => {
    const { service } = buildService({}, null);

    await expect(service.guess('asdfasdfasdf', 1)).rejects.toThrow('No encontramos');
  });

  it('reutiliza la ficha en cache en vez de pedirla dos veces a Steam', async () => {
    const secretAppId = secretAppIdFor(today());
    const secret = facts({ appId: secretAppId, name: 'El Secreto' });
    const guessed = facts({ appId: 999_001, name: 'Repetido' });

    const { service, getGameFacts } = buildService(
      { [secretAppId]: secret, 999_001: guessed },
      { appId: 999_001, name: 'Repetido' },
    );

    await service.guess('Repetido', 1);
    await service.guess('Repetido', 2);

    const callsForGuessed = getGameFacts.mock.calls.filter(([appId]) => appId === 999_001).length;
    const callsForSecret = getGameFacts.mock.calls.filter(([appId]) => appId === secretAppId).length;
    expect(callsForGuessed).toBe(1);
    expect(callsForSecret).toBe(1);
  });
});
