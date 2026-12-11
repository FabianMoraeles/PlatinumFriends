import type { ConfigService } from '@nestjs/config';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { SteamAccessError, SteamClient, SteamServerError } from './steam.client';

/** Respuestas de Steam por endpoint, tal y como llegan de verdad. */
function steamAnswers(answers: Record<string, { status: number; body: unknown }>) {
  vi.stubGlobal('fetch', async (url: URL) => {
    const answer = Object.entries(answers).find(([path]) => url.pathname.includes(path))?.[1];
    return new Response(JSON.stringify(answer?.body), { status: answer?.status ?? 404 });
  });
}

const failure = (error: string) => ({ playerstats: { error, success: false } });

describe('SteamClient.getPlayerAchievements', () => {
  const client = new SteamClient({ get: () => 'clave' } as unknown as ConfigService);

  beforeEach(() => {
    vi.useFakeTimers({ shouldAdvanceTime: true, advanceTimeDelta: 1_000 });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.useRealTimers();
  });

  it('un 400 "no stats" es un juego sin logros, no un fallo', async () => {
    steamAnswers({
      GetPlayerAchievements: { status: 400, body: failure('Requested app has no stats') },
    });

    expect(await client.getPlayerAchievements('1', 10)).toBeNull();
  });

  it('un 500 fijo tambien lo es si el catalogo dice que no tiene logros', async () => {
    steamAnswers({
      GetPlayerAchievements: { status: 500, body: failure('Internal server error') },
      GetSchemaForGame: { status: 200, body: { game: {} } },
    });

    expect(await client.getPlayerAchievements('1', 10)).toBeNull();
  });

  it('un 500 en un juego con logros si es un fallo', async () => {
    steamAnswers({
      GetPlayerAchievements: { status: 500, body: failure('Internal server error') },
      GetSchemaForGame: {
        status: 200,
        body: { game: { availableGameStats: { achievements: [{}] } } },
      },
    });

    await expect(client.getPlayerAchievements('1', 10)).rejects.toBeInstanceOf(SteamServerError);
  });

  it('un perfil privado si es un fallo', async () => {
    steamAnswers({
      GetPlayerAchievements: { status: 403, body: failure('Profile is not public') },
    });

    await expect(client.getPlayerAchievements('1', 10)).rejects.toBeInstanceOf(SteamAccessError);
  });
});
