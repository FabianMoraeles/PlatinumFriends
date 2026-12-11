import { Injectable, Logger, NotFoundException } from '@nestjs/common';
import type { GamedleGameFacts } from '@gc/types';
import type {
  AchievementsResult,
  GamingPlatformAdapter,
  PlatformGame,
  PlatformProfile,
} from '../platform-adapter';
import { SteamAccessError, SteamClient } from './steam.client';
import {
  mapAchievements,
  mapBorrowedPlaytimes,
  mapGames,
  mapProfile,
  mapStoreCovers,
} from './steam.mapper';

/**
 * Implementacion de `GamingPlatformAdapter` para Steam.
 *
 * Es la unica clase que junta el cliente HTTP con el mapper. Todo lo que sale
 * de aqui ya son modelos de Game Circle.
 */
@Injectable()
export class SteamAdapter implements GamingPlatformAdapter {
  readonly platformSlug = 'steam';
  private readonly logger = new Logger(SteamAdapter.name);

  constructor(private readonly client: SteamClient) {}

  isConfigured(): boolean {
    return this.client.isConfigured();
  }

  async getProfile(steamId: string): Promise<PlatformProfile> {
    const summary = await this.client.getPlayerSummary(steamId);
    if (!summary) {
      throw new NotFoundException('No existe ningun perfil de Steam con ese identificador');
    }
    return mapProfile(summary);
  }

  async getGames(steamId: string): Promise<PlatformGame[]> {
    return mapGames(await this.client.getOwnedGames(steamId));
  }

  async getAchievements(steamId: string, externalGameId: string): Promise<AchievementsResult> {
    const appId = Number(externalGameId);
    if (!Number.isInteger(appId)) {
      return { kind: 'unavailable', reason: `appId invalido: ${externalGameId}` };
    }

    try {
      const result = await this.client.getPlayerAchievements(steamId, appId);

      // null significa que el juego no tiene logros, que es un dato valido.
      if (result === null) {
        return { kind: 'unsupported' };
      }

      return { kind: 'ok', achievements: mapAchievements(result.achievements), gameName: result.gameName };
    } catch (error) {
      if (error instanceof SteamAccessError) {
        return { kind: 'unavailable', reason: error.message };
      }
      throw error;
    }
  }

  /** Resuelve lo que pega el usuario a un SteamID64. */
  async resolveVanity(vanity: string): Promise<string | null> {
    return this.client.resolveVanityUrl(vanity);
  }

  /**
   * Minutos jugados a juegos prestados, por id. Solo los hay para el dueno de la
   * API key; para el resto, o si Steam falla, viene vacio.
   */
  async getBorrowedPlaytimes(steamId: string): Promise<Map<string, number>> {
    try {
      const library = await this.client.getOwnedGames(steamId);
      return mapBorrowedPlaytimes(library, await this.client.getKeyOwnerPlaytimes());
    } catch (error) {
      this.logger.warn(`No se pudieron leer las horas de juegos prestados: ${String(error)}`);
      return new Map();
    }
  }

  /** Portadas reales de la tienda, por id de juego. */
  async getCovers(externalGameIds: string[]): Promise<Map<string, string>> {
    return mapStoreCovers(await this.client.getStoreItems(externalGameIds));
  }

  /** Busca un juego por nombre en la tienda de Steam. */
  async searchGame(term: string): Promise<{ appId: number; name: string } | null> {
    return this.client.searchStoreApp(term);
  }

  /**
   * Ficha de un juego para el "adivina el juego": año, genero, desarrollador,
   * plataformas y total de logros. Nunca se persiste, se pide a Steam cada
   * vez (con cache corta en quien llame).
   */
  async getGameFacts(appId: number): Promise<GamedleGameFacts | null> {
    const details = await this.client.getAppDetails(appId);
    if (!details || details.type !== 'game') {
      return null;
    }

    let achievementsTotal = 0;
    try {
      achievementsTotal = await this.client.getAchievementCount(appId);
    } catch (error) {
      // Algunos juegos no exponen su esquema de logros (o la cuenta no tiene
      // key configurada); para el juego de adivinar eso vale como "sin datos
      // de logros", no un fallo que tumbe la ficha entera.
      this.logger.warn(`No se pudo leer el total de logros de ${appId}: ${String(error)}`);
    }

    const releaseYear = parseReleaseYear(details.release_date?.date);

    return {
      appId,
      name: details.name,
      releaseYear,
      genres: details.genres?.map((genre) => genre.description) ?? [],
      developers: details.developers ?? [],
      publishers: details.publishers ?? [],
      gameModes:
        details.categories
          ?.filter((category) => GAME_MODE_CATEGORY_IDS.has(category.id))
          .map((category) => category.description) ?? [],
      esrbRating: details.ratings?.esrb?.rating ?? null,
      platforms: {
        windows: details.platforms?.windows ?? false,
        mac: details.platforms?.mac ?? false,
        linux: details.platforms?.linux ?? false,
      },
      achievementsTotal,
      coverUrl: details.header_image ?? null,
    };
  }
}

/**
 * IDs de categoria de Steam que describen el modo de juego (verificados a
 * mano contra la API real: 2=Un jugador, 1=Multijugador, 49=JcJ,
 * 36=JcJ en linea, 9=Cooperativo, 38=Cooperativo en linea). El id es estable
 * entre idiomas; la descripcion ya llega traducida por el parametro l=spanish.
 */
const GAME_MODE_CATEGORY_IDS = new Set([1, 2, 9, 36, 38, 49]);

function parseReleaseYear(dateText: string | undefined): number | null {
  const match = dateText?.match(/\d{4}/);
  return match ? Number(match[0]) : null;
}
