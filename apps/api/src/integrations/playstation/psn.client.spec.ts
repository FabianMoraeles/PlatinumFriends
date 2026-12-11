import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { ConfigService } from '@nestjs/config';
import * as psn from 'psn-api';
import { PlaystationAdapter } from './playstation.adapter';
import { PsnAuth } from './psn-auth';
import { PsnClient } from './psn.client';
import { PsnRateLimiter } from './psn-rate-limiter';
import {
  PsnCredentialsError,
  PsnNotConfiguredError,
  PsnPrivateError,
  PsnRateLimitError,
  PsnUnavailableError,
} from './psn.errors';

vi.mock('psn-api', () => ({
  exchangeNpssoForAccessCode: vi.fn(),
  exchangeAccessCodeForAuthTokens: vi.fn(),
  exchangeRefreshTokenForAuthTokens: vi.fn(),
  getProfileFromAccountId: vi.fn(),
  getProfileFromUserName: vi.fn(),
  getTitleTrophies: vi.fn(),
  getUserPlayedGames: vi.fn(),
  getUserTitles: vi.fn(),
  getUserTrophiesEarnedForTitle: vi.fn(),
  getUserTrophiesForSpecificTitle: vi.fn(),
}));

const api = vi.mocked(psn);

function tokens(accessToken: string, expiresIn = 3600) {
  return {
    accessToken,
    expiresIn,
    refreshToken: `refresh-${accessToken}`,
    refreshTokenExpiresIn: 60 * 24 * 3600,
    idToken: '',
    scope: '',
    tokenType: 'bearer',
  };
}

/** Lo que devuelve psn-api cuando Sony rechaza el canje: no lanza, deja huecos. */
const REJECTED = {} as ReturnType<typeof tokens>;

function createClient(npsso = 'npsso-de-prueba') {
  const config = { get: () => npsso } as unknown as ConfigService;
  return new PsnClient(new PsnAuth(config));
}

function title(id: string) {
  return { npCommunicationId: id } as psn.TrophyTitle;
}

beforeEach(() => {
  vi.resetAllMocks();
  api.exchangeNpssoForAccessCode.mockResolvedValue('codigo');
  api.exchangeAccessCodeForAuthTokens.mockResolvedValue(tokens('A'));
  api.getUserTitles.mockResolvedValue({ trophyTitles: [], totalItemCount: 0 });
});

afterEach(() => {
  vi.useRealTimers();
});

describe('sesion de la cuenta de servicio', () => {
  it('sin PSN_NPSSO lo dice en vez de intentarlo', async () => {
    const client = createClient('');

    expect(client.isConfigured()).toBe(false);
    await expect(client.getTitles('1')).rejects.toBeInstanceOf(PsnNotConfiguredError);
    expect(api.exchangeNpssoForAccessCode).not.toHaveBeenCalled();
  });

  it('entra una sola vez aunque haya peticiones simultaneas', async () => {
    const client = createClient();

    await Promise.all([client.getTitles('1'), client.getTitles('2'), client.getTitles('3')]);

    expect(api.exchangeNpssoForAccessCode).toHaveBeenCalledTimes(1);
  });

  it('renueva con el refresh token cuando caduca el de acceso', async () => {
    vi.useFakeTimers();
    api.exchangeRefreshTokenForAuthTokens.mockResolvedValue(tokens('B'));
    const client = createClient();
    await client.getTitles('1');

    vi.advanceTimersByTime(3600 * 1000);
    await client.getTitles('1');

    expect(api.exchangeRefreshTokenForAuthTokens).toHaveBeenCalledWith('refresh-A');
    expect(api.exchangeNpssoForAccessCode).toHaveBeenCalledTimes(1);
    expect(api.getUserTitles.mock.lastCall?.[0]).toEqual({ accessToken: 'B' });
  });

  it('si Sony no acepta el refresh token vuelve a entrar con el NPSSO', async () => {
    vi.useFakeTimers();
    api.exchangeRefreshTokenForAuthTokens.mockResolvedValue(REJECTED);
    const client = createClient();
    await client.getTitles('1');

    vi.advanceTimersByTime(3600 * 1000);
    await client.getTitles('1');

    expect(api.exchangeNpssoForAccessCode).toHaveBeenCalledTimes(2);
  });

  it('con el NPSSO caducado avisa y no insiste contra el login de Sony', async () => {
    api.exchangeAccessCodeForAuthTokens.mockResolvedValue(REJECTED);
    const client = createClient();

    await expect(client.getTitles('1')).rejects.toBeInstanceOf(PsnCredentialsError);
    await expect(client.getTitles('1')).rejects.toBeInstanceOf(PsnCredentialsError);

    expect(api.exchangeNpssoForAccessCode).toHaveBeenCalledTimes(1);
  });

  it('no confunde una caida de red con una credencial caducada', async () => {
    api.exchangeNpssoForAccessCode.mockRejectedValueOnce(new TypeError('fetch failed'));
    const client = createClient();

    await expect(client.getTitles('1')).rejects.toBeInstanceOf(PsnUnavailableError);
    await expect(client.getTitles('1')).resolves.toEqual([]);
  });
});

describe('errores que psn-api devuelve como si fueran respuestas', () => {
  function failWith(message: string) {
    return { error: { message } } as unknown as psn.UserTitlesResponse;
  }

  it('reconoce los trofeos privados', async () => {
    api.getUserTitles.mockResolvedValue(failWith('Not permitted by access control'));

    await expect(createClient().getTitles('1')).rejects.toBeInstanceOf(PsnPrivateError);
  });

  it('con el token caducado renueva y repite una vez', async () => {
    api.getUserTitles
      .mockResolvedValueOnce(failWith('Expired token'))
      .mockResolvedValueOnce({ trophyTitles: [title('X')], totalItemCount: 1 });
    api.exchangeRefreshTokenForAuthTokens.mockResolvedValue(tokens('B'));

    await expect(createClient().getTitles('1')).resolves.toHaveLength(1);
    expect(api.getUserTitles).toHaveBeenCalledTimes(2);
  });

  it('cuando Sony corta por limite deja de pedir', async () => {
    api.getUserTitles.mockResolvedValue(failWith('Rate limit exceeded'));
    const client = createClient();

    await expect(client.getTitles('1')).rejects.toBeInstanceOf(PsnRateLimitError);
    await expect(client.getTitles('1')).rejects.toBeInstanceOf(PsnRateLimitError);
    expect(api.getUserTitles).toHaveBeenCalledTimes(1);
  });

  it('una respuesta con otra forma es un fallo, no una biblioteca vacia', async () => {
    api.getUserTitles.mockResolvedValue({} as psn.UserTitlesResponse);

    await expect(createClient().getTitles('1')).rejects.toBeInstanceOf(PsnUnavailableError);
  });
});

it('recorre todas las paginas de juegos', async () => {
  api.getUserTitles
    .mockResolvedValueOnce({ trophyTitles: [title('A')], totalItemCount: 2, nextOffset: 800 })
    .mockResolvedValueOnce({ trophyTitles: [title('B')], totalItemCount: 2 });

  const titles = await createClient().getTitles('1');

  expect(titles.map((entry) => entry.npCommunicationId)).toEqual(['A', 'B']);
  expect(api.getUserTitles.mock.lastCall?.[2]).toMatchObject({ offset: 800 });
});

describe('horas jugadas', () => {
  const trophySet = { ...title('NPWR1'), npServiceName: 'trophy' } as psn.TrophyTitle;

  it('pregunta de cinco en cinco y recuerda las listas que ya conoce', async () => {
    api.getUserTrophiesForSpecificTitle.mockImplementation(async (_auth, _id, { npTitleIds }) => ({
      titles: npTitleIds.split(',').map((npTitleId) => ({ npTitleId, trophyTitles: [trophySet] })),
    }));
    const client = createClient();
    const ids = ['1', '2', '3', '4', '5', '6'];

    const sets = await client.getTrophySets('1', ids);
    await client.getTrophySets('2', ids);

    expect(sets.get('6')).toBe('trophy:NPWR1');
    expect(api.getUserTrophiesForSpecificTitle).toHaveBeenCalledTimes(2);
  });

  it('si la cuenta las oculta, los juegos llegan igual pero sin horas', async () => {
    const counts: psn.TrophyCounts = { bronze: 1, silver: 0, gold: 0, platinum: 0 };
    api.getUserTitles.mockResolvedValue({
      trophyTitles: [{ ...trophySet, definedTrophies: counts, earnedTrophies: counts }],
      totalItemCount: 1,
    });
    api.getUserPlayedGames.mockRejectedValue(new Error('Not permitted by access control'));

    const games = await new PlaystationAdapter(createClient()).getGames('1');

    expect(games).toMatchObject([{ externalGameId: 'trophy:NPWR1', playtimeMinutes: null }]);
  });
});

describe('buscar una cuenta', () => {
  it('devuelve el perfil de ese ID', async () => {
    api.getProfileFromUserName.mockResolvedValue({
      profile: { onlineId: 'Diego', accountId: '42' },
    } as psn.ProfileFromUserNameResponse);

    expect(await createClient().findAccount('diego')).toMatchObject({ accountId: '42' });
  });

  it('un ID que no existe es null, no un error', async () => {
    api.getProfileFromUserName.mockRejectedValue(new Error("User not found (user: 'diego')"));

    expect(await createClient().findAccount('diego')).toBeNull();
  });

  it('si Sony falla no dice que la cuenta no existe', async () => {
    api.getProfileFromUserName.mockRejectedValue(new TypeError('fetch failed'));

    await expect(createClient().findAccount('diego')).rejects.toBeInstanceOf(PsnUnavailableError);
  });
});

describe('PsnRateLimiter', () => {
  it('corta al llegar al limite y libera cuando pasa la ventana', () => {
    vi.useFakeTimers();
    const limiter = new PsnRateLimiter(2, 1000);
    limiter.take();
    limiter.take();

    expect(() => limiter.take()).toThrow(PsnRateLimitError);

    vi.advanceTimersByTime(1000);
    expect(() => limiter.take()).not.toThrow();
  });

  it('la sincronizacion deja cupo para vincular cuentas', () => {
    const limiter = new PsnRateLimiter(3, 1000);
    limiter.take(1);
    limiter.take(1);

    expect(() => limiter.take(1)).toThrow(PsnRateLimitError);
    expect(() => limiter.take()).not.toThrow();
  });
});
