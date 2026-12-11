import { HttpException, Injectable, Logger } from '@nestjs/common';
import {
  getProfileFromAccountId,
  getProfileFromUserName,
  getTitleTrophies,
  getUserPlayedGames,
  getUserTitles,
  getUserTrophiesEarnedForTitle,
  getUserTrophiesForSpecificTitle,
  type AuthorizationPayload,
  type ProfileFromAccountIdResponse,
  type ProfileFromUserNameResponse,
  type TitleThinTrophy,
  type TrophyTitle,
  type UserPlayedGamesResponse,
  type UserThinTrophy,
} from 'psn-api';
import { PsnAuth } from './psn-auth';
import { toExternalGameId } from './psn.mapper';
import { PsnRateLimiter } from './psn-rate-limiter';
import { PsnNotFoundError, PsnPrivateError, PsnUnavailableError } from './psn.errors';
import { withTimeout } from './psn-timeout';

export type PsnServiceName = TrophyTitle['npServiceName'];
export type PsnAccount = ProfileFromUserNameResponse['profile'];

export type PsnPlayedGame = UserPlayedGamesResponse['titles'][number];

const TITLES_PAGE_SIZE = 800;
const PLAYED_PAGE_SIZE = 200;

/** Maximo que admite Sony al preguntar por las listas de trofeos de varios juegos. */
const TROPHY_SETS_PER_REQUEST = 5;

/** Peticiones que la sincronizacion deja libres para quien este vinculando su cuenta. */
const SYNC_RESERVE = 20;

const SPANISH = { 'Accept-Language': 'es-ES' };

/**
 * Cliente de PlayStation sobre `psn-api`.
 *
 * Sony no tiene API publica: esto usa la interna de su web y puede cambiar sin
 * aviso. Por eso todo lo que sabe de ella se queda en esta carpeta.
 */
@Injectable()
export class PsnClient {
  private readonly logger = new Logger(PsnClient.name);
  private readonly limiter = new PsnRateLimiter();
  /** Id externo de la lista de trofeos, por id de juego. */
  private readonly trophySets = new Map<string, string>();

  constructor(private readonly auth: PsnAuth) {}

  isConfigured(): boolean {
    return this.auth.isConfigured();
  }

  /**
   * Busca una cuenta por su ID de PSN exacto.
   *
   * No usa `makeUniversalSearch`, que es lo que recomienda psn-api: ese buscador
   * se deja fuera cuentas que existen (comprobado con la de servicio).
   */
  async findAccount(onlineId: string): Promise<PsnAccount | null> {
    try {
      const { profile } = await this.request((auth) => getProfileFromUserName(auth, onlineId));
      return profile;
    } catch (error) {
      if (error instanceof PsnNotFoundError) return null;
      throw error;
    }
  }

  getProfile(accountId: string): Promise<ProfileFromAccountIdResponse> {
    return this.request((auth) => getProfileFromAccountId(auth, accountId));
  }

  async getTitles(accountId: string): Promise<TrophyTitle[]> {
    const titles: TrophyTitle[] = [];
    let offset: number | undefined = 0;

    while (offset !== undefined) {
      const page: number = offset;
      const response = await this.request(
        (auth) => getUserTitles(auth, accountId, { limit: TITLES_PAGE_SIZE, offset: page }),
        SYNC_RESERVE,
      );
      if (!Array.isArray(response.trophyTitles)) {
        throw new PsnUnavailableError();
      }

      titles.push(...response.trophyTitles);
      offset = response.nextOffset && response.nextOffset > page ? response.nextOffset : undefined;
    }

    return titles;
  }

  /** Juegos de PS4 y PS5 con su tiempo jugado. Sony no lo registra en PS3 ni Vita. */
  async getPlayedGames(accountId: string): Promise<PsnPlayedGame[]> {
    const games: PsnPlayedGame[] = [];
    let offset: number | undefined = 0;

    while (offset !== undefined) {
      const page: number = offset;
      const response = await this.request(
        (auth) => getUserPlayedGames(auth, accountId, { limit: PLAYED_PAGE_SIZE, offset: page }),
        SYNC_RESERVE,
      );
      if (!Array.isArray(response.titles)) {
        throw new PsnUnavailableError();
      }

      games.push(...response.titles);
      offset = response.nextOffset && response.nextOffset > page ? response.nextOffset : undefined;
    }

    return games;
  }

  /**
   * Lista de trofeos de cada juego. Hace falta porque el tiempo jugado viene con
   * el id del juego (`CUSA…`) y los trofeos con el de la lista (`NPWR…`).
   *
   * Esa relacion no cambia, asi que se recuerda y no se gasta cupo dos veces.
   */
  async getTrophySets(accountId: string, titleIds: string[]): Promise<ReadonlyMap<string, string>> {
    const unknown = titleIds.filter((titleId) => !this.trophySets.has(titleId));

    for (let i = 0; i < unknown.length; i += TROPHY_SETS_PER_REQUEST) {
      const npTitleIds = unknown.slice(i, i + TROPHY_SETS_PER_REQUEST).join(',');
      const response = await this.request(
        (auth) => getUserTrophiesForSpecificTitle(auth, accountId, { npTitleIds }),
        SYNC_RESERVE,
      );
      if (!Array.isArray(response.titles)) {
        throw new PsnUnavailableError();
      }

      for (const { npTitleId, trophyTitles } of response.titles) {
        const [trophySet] = trophyTitles ?? [];
        if (trophySet) this.trophySets.set(npTitleId, toExternalGameId(trophySet));
      }
    }

    return this.trophySets;
  }

  /** Catalogo de trofeos del juego y cuales tiene la cuenta. Son dos peticiones. */
  async getTrophies(
    accountId: string,
    npCommunicationId: string,
    npServiceName: PsnServiceName,
  ): Promise<{ catalog: TitleThinTrophy[]; earned: UserThinTrophy[] }> {
    const catalog = await this.request(
      (auth) =>
        getTitleTrophies(auth, npCommunicationId, 'all', {
          npServiceName,
          headerOverrides: SPANISH,
        }),
      SYNC_RESERVE,
    );
    const earned = await this.request(
      (auth) =>
        getUserTrophiesEarnedForTitle(auth, accountId, npCommunicationId, 'all', {
          npServiceName,
        }),
      SYNC_RESERVE,
    );

    if (!Array.isArray(catalog.trophies) || !Array.isArray(earned.trophies)) {
      throw new PsnUnavailableError();
    }

    return { catalog: catalog.trophies, earned: earned.trophies };
  }

  // -------------------------------------------------------------------------

  private async request<T>(
    call: (auth: AuthorizationPayload) => Promise<T>,
    reserve = 0,
  ): Promise<T> {
    for (let attempt = 1; ; attempt += 1) {
      const accessToken = await this.auth.accessToken();
      this.limiter.take(reserve);

      const result = await this.attempt(() => call({ accessToken }));
      if (result.ok) return result.value;

      // El token pudo morir antes de tiempo; con uno nuevo se prueba otra vez.
      if (attempt === 1 && /(expired|invalid).*token|token.*(expired|invalid)/i.test(result.message)) {
        this.auth.invalidate(accessToken);
        continue;
      }

      throw this.toException(result.message);
    }
  }

  /**
   * Segun la funcion, `psn-api` lanza el error de Sony o lo devuelve como si
   * fuera la respuesta. Aqui se unifican los dos casos.
   */
  private async attempt<T>(
    call: () => Promise<T>,
  ): Promise<{ ok: true; value: T } | { ok: false; message: string }> {
    try {
      const value = await withTimeout(call());
      const error = (value as { error?: { message?: string } } | null)?.error;
      return error
        ? { ok: false, message: error.message ?? 'Error sin mensaje' }
        : { ok: true, value };
    } catch (error) {
      return { ok: false, message: error instanceof Error ? error.message : String(error) };
    }
  }

  private toException(message: string): HttpException {
    if (/rate limit|too many/i.test(message)) {
      this.logger.warn(`Sony limito las peticiones: ${message}`);
      return this.limiter.block();
    }
    if (/not permitted|access control|privacy/i.test(message)) {
      return new PsnPrivateError();
    }
    if (/not found/i.test(message)) {
      return new PsnNotFoundError();
    }

    this.logger.warn(`PlayStation fallo: ${message}`);
    return new PsnUnavailableError();
  }
}
