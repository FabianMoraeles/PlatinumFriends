import { HttpException, HttpStatus, Injectable, Logger, ServiceUnavailableException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

/**
 * Cliente HTTP puro contra la Steam Web API.
 *
 * Aqui viven las formas crudas de Steam y nada mas. No conoce Prisma ni los
 * modelos de dominio: eso es trabajo del mapper.
 */

export interface SteamOwnedGame {
  appid: number;
  name?: string;
  playtime_forever?: number;
  img_icon_url?: string;
  has_community_visible_stats?: boolean;
  rtime_last_played?: number;
}

export interface SteamPlayerAchievement {
  apiname: string;
  achieved: 0 | 1;
  unlocktime: number;
  name?: string;
  description?: string;
}

export interface SteamPlayerSummary {
  steamid: string;
  personaname: string;
  avatarfull?: string;
  profileurl?: string;
  communityvisibilitystate?: number;
}

export type SteamPlaytime = Pick<SteamOwnedGame, 'appid' | 'playtime_forever'>;

export interface SteamStoreItem {
  appid?: number;
  assets?: {
    /** Ruta con el hueco `${FILENAME}`, que se rellena con `header`. */
    asset_url_format?: string;
    header?: string;
  };
}

export interface SteamAppDetails {
  name: string;
  type?: string;
  release_date?: { coming_soon: boolean; date: string };
  developers?: string[];
  publishers?: string[];
  genres?: Array<{ id: string; description: string }>;
  /** Incluye modo de juego (Un jugador, Multijugador, Cooperativo...) entre otras marcas. */
  categories?: Array<{ id: number; description: string }>;
  /** Clasificaciones regionales; no todos los juegos traen esrb relleno. */
  ratings?: Record<string, { rating?: string; descriptors?: string } | undefined>;
  platforms?: { windows: boolean; mac: boolean; linux: boolean };
  header_image?: string;
}

/**
 * Steam responde 403 tanto si el perfil es privado como si el juego no expone
 * stats. Extiende HttpException para que el motivo llegue al usuario en vez de
 * convertirse en un 500 generico: casi siempre lo arregla el mismo cambiando
 * su privacidad.
 */
/** Steam contesto con un fallo suyo (5xx) incluso tras reintentar. */
export class SteamServerError extends ServiceUnavailableException {}

export class SteamAccessError extends HttpException {
  constructor(
    readonly steamStatus: number,
    message: string,
  ) {
    super(
      message,
      steamStatus === 429 ? HttpStatus.TOO_MANY_REQUESTS : HttpStatus.BAD_REQUEST,
    );
    this.name = 'SteamAccessError';
  }
}

export class SteamNotConfiguredError extends HttpException {
  constructor() {
    super(
      'Falta STEAM_API_KEY. Consiguela en https://steamcommunity.com/dev/apikey y ponla en el .env.',
      HttpStatus.SERVICE_UNAVAILABLE,
    );
    this.name = 'SteamNotConfiguredError';
  }
}

const BASE_URL = 'https://api.steampowered.com';
const REQUEST_TIMEOUT_MS = 15_000;

/**
 * Reintentos para 403/429 y errores de red. Steam a veces bloquea rafagas de
 * peticiones a nivel de IP (un 403 identico al de un perfil privado, pero
 * transitorio) cuando se sincronizan muchos juegos seguidos; un par de
 * reintentos con espera suele bastar para que se recupere solo.
 */
const MAX_ATTEMPTS = 3;
const RETRY_DELAYS_MS = [800, 2_000];

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

@Injectable()
export class SteamClient {
  private readonly logger = new Logger(SteamClient.name);

  constructor(private readonly config: ConfigService) {}

  isConfigured(): boolean {
    return Boolean(this.config.get<string>('STEAM_API_KEY'));
  }

  private apiKey(): string {
    const key = this.config.get<string>('STEAM_API_KEY');
    if (!key) {
      throw new SteamNotConfiguredError();
    }
    return key;
  }

  async getPlayerSummary(steamId: string): Promise<SteamPlayerSummary | null> {
    const data = await this.request<{ response?: { players?: SteamPlayerSummary[] } }>(
      '/ISteamUser/GetPlayerSummaries/v2/',
      { steamids: steamId },
    );
    return data.response?.players?.[0] ?? null;
  }

  /** Resuelve una URL personalizada (steamcommunity.com/id/loquesea) a un SteamID64. */
  async resolveVanityUrl(vanity: string): Promise<string | null> {
    const data = await this.request<{ response?: { success: number; steamid?: string } }>(
      '/ISteamUser/ResolveVanityURL/v1/',
      { vanityurl: vanity },
    );
    return data.response?.success === 1 ? (data.response.steamid ?? null) : null;
  }

  /**
   * Busca un juego por nombre en la tienda de Steam. Vive en un host distinto
   * (`store.steampowered.com`, no `api.steampowered.com`) y no lleva API key:
   * es el buscador publico de la tienda, no la Web API con clave.
   */
  async searchStoreApp(term: string): Promise<{ appId: number; name: string } | null> {
    const url = new URL('https://store.steampowered.com/api/storesearch/');
    url.searchParams.set('term', term);
    url.searchParams.set('cc', 'us');
    url.searchParams.set('l', 'spanish');

    let response: Response;
    try {
      response = await fetch(url, {
        signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
        headers: { accept: 'application/json' },
      });
    } catch (cause) {
      this.logger.warn(`La tienda de Steam no respondio buscando "${term}": ${String(cause)}`);
      throw new ServiceUnavailableException('Steam no responde ahora mismo. Intentalo mas tarde.');
    }

    if (!response.ok) {
      throw new ServiceUnavailableException(`Steam respondio ${response.status} buscando el juego`);
    }

    const data = (await response.json()) as { items?: Array<{ id: number; name: string }> };
    const match = data.items?.[0];
    return match ? { appId: match.id, name: match.name } : null;
  }

  /** Ficha publica de la tienda: año, genero, desarrollador, plataformas. */
  async getAppDetails(appId: number): Promise<SteamAppDetails | null> {
    const url = new URL('https://store.steampowered.com/api/appdetails');
    url.searchParams.set('appids', String(appId));
    url.searchParams.set('cc', 'us');
    url.searchParams.set('l', 'spanish');

    let response: Response;
    try {
      response = await fetch(url, {
        signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
        headers: { accept: 'application/json' },
      });
    } catch (cause) {
      this.logger.warn(`La tienda de Steam no respondio pidiendo la ficha de ${appId}: ${String(cause)}`);
      throw new ServiceUnavailableException('Steam no responde ahora mismo. Intentalo mas tarde.');
    }

    if (!response.ok) {
      throw new ServiceUnavailableException(`Steam respondio ${response.status} pidiendo la ficha de ${appId}`);
    }

    const data = (await response.json()) as Record<string, { success?: boolean; data?: SteamAppDetails }>;
    const entry = data[String(appId)];
    return entry?.success && entry.data ? entry.data : null;
  }

  /** Fichas de la tienda con sus imagenes. Admite muchos juegos por peticion. */
  async getStoreItems(appIds: string[]): Promise<SteamStoreItem[]> {
    const data = await this.request<{ response?: { store_items?: SteamStoreItem[] } }>(
      '/IStoreBrowseService/GetItems/v1/',
      {
        input_json: JSON.stringify({
          ids: appIds.map((appId) => ({ appid: Number(appId) })),
          context: { language: 'spanish', country_code: 'US' },
          data_request: { include_assets: true },
        }),
      },
    );
    return data.response?.store_items ?? [];
  }

  /** Cuantos logros tiene un juego en total (catalogo, no progreso de nadie). */
  async getAchievementCount(appId: number): Promise<number> {
    const data = await this.request<{ game?: { availableGameStats?: { achievements?: unknown[] } } }>(
      '/ISteamUserStats/GetSchemaForGame/v2/',
      { appid: String(appId), l: 'spanish' },
    );
    return data.game?.availableGameStats?.achievements?.length ?? 0;
  }

  async getOwnedGames(steamId: string): Promise<SteamOwnedGame[]> {
    const data = await this.request<{ response?: { games?: SteamOwnedGame[] } }>(
      '/IPlayerService/GetOwnedGames/v1/',
      {
        steamid: steamId,
        include_appinfo: '1',
        include_played_free_games: '1',
      },
    );

    // Un perfil privado devuelve 200 con un objeto vacio, no un error.
    if (!data.response || data.response.games === undefined) {
      throw new SteamAccessError(
        403,
        'Steam no devolvio la biblioteca. Comprueba que "Detalles del juego" sea publico en tu privacidad de Steam.',
      );
    }

    return data.response.games;
  }

  /**
   * Todo lo que ha jugado el DUENO DE LA API KEY, tenga o no el juego: es la
   * unica lista con las horas de los prestados. No admite pedir la de otro.
   */
  async getKeyOwnerPlaytimes(): Promise<SteamPlaytime[]> {
    const data = await this.request<{ response?: { games?: SteamPlaytime[] } }>(
      '/IPlayerService/ClientGetLastPlayedTimes/v1/',
      { min_last_played: '0' },
    );
    return data.response?.games ?? [];
  }

  /**
   * Logros del jugador en un juego. `l=es` hace que Steam incluya el nombre y
   * la descripcion traducidos, evitando una segunda llamada al esquema.
   *
   * Steam de regalo manda tambien el nombre del juego en la misma respuesta
   * (`gameName`), lo que sirve para dar de alta un juego por appId sin tener
   * que pedirselo a otro endpoint aparte.
   */
  async getPlayerAchievements(
    steamId: string,
    appId: number,
  ): Promise<{ gameName: string | null; achievements: SteamPlayerAchievement[] } | null> {
    try {
      const data = await this.request<{
        playerstats?: {
          success?: boolean;
          error?: string;
          gameName?: string;
          achievements?: SteamPlayerAchievement[];
        };
      }>('/ISteamUserStats/GetPlayerAchievements/v1/', {
        steamid: steamId,
        appid: String(appId),
        l: 'spanish',
      });

      const stats = data.playerstats;
      if (!stats?.success) {
        throw new SteamAccessError(403, stats?.error ?? 'Steam no devolvio los logros');
      }

      return { gameName: stats.gameName ?? null, achievements: stats.achievements ?? [] };
    } catch (error) {
      // "Requested app has no stats" es informacion, no un fallo.
      if (error instanceof SteamAccessError && /no stats|not have stats/i.test(error.message)) {
        return null;
      }
      // Con algunos juegos sin logros Steam falla siempre con un 500 en vez de
      // decirlo. El catalogo del juego es quien lo aclara.
      if (error instanceof SteamServerError && (await this.hasNoAchievements(appId))) {
        return null;
      }
      throw error;
    }
  }

  private async hasNoAchievements(appId: number): Promise<boolean> {
    try {
      return (await this.getAchievementCount(appId)) === 0;
    } catch {
      return false;
    }
  }

  private async request<T>(path: string, params: Record<string, string>): Promise<T> {
    const url = new URL(`${BASE_URL}${path}`);
    url.searchParams.set('key', this.apiKey());
    for (const [key, value] of Object.entries(params)) {
      url.searchParams.set(key, value);
    }

    for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt += 1) {
      let response: Response;
      try {
        response = await fetch(url, {
          signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
          headers: { accept: 'application/json' },
        });
      } catch (cause) {
        if (attempt < MAX_ATTEMPTS) {
          this.logger.warn(`Steam no respondio en ${path} (intento ${attempt}): ${String(cause)}`);
          await sleep(RETRY_DELAYS_MS[attempt - 1]);
          continue;
        }
        this.logger.warn(`Steam no respondio en ${path}: ${String(cause)}`);
        throw new ServiceUnavailableException('Steam no responde ahora mismo. Intentalo mas tarde.');
      }

      if (response.status === 401 || response.status === 403) {
        // Steam devuelve el mismo 403 tanto si es un bloqueo pasajero (pagina
        // de bloqueo, sin cuerpo JSON reconocible) como si es una negativa
        // real y estable (ej. "Profile is not public" cuando la cuenta no es
        // la duena de la licencia del juego, tipico de prestamos por Family
        // Sharing). Solo tiene sentido reintentar el primer caso: si Steam ya
        // nos dio una respuesta de verdad, reintentar no va a cambiar nada.
        const reason = await this.readSteamErrorReason(response);

        if (reason === null && attempt < MAX_ATTEMPTS) {
          this.logger.warn(`Steam respondio ${response.status} en ${path} (intento ${attempt}), reintentando`);
          await sleep(RETRY_DELAYS_MS[attempt - 1]);
          continue;
        }

        throw new SteamAccessError(
          response.status,
          reason ?? 'Steam denego el acceso. El perfil puede ser privado o la API key no ser valida.',
        );
      }

      if (response.status === 429) {
        if (attempt < MAX_ATTEMPTS) {
          this.logger.warn(`Steam respondio 429 en ${path} (intento ${attempt}), reintentando`);
          await sleep(RETRY_DELAYS_MS[attempt - 1]);
          continue;
        }
        throw new SteamAccessError(429, 'Steam esta limitando las peticiones. Reintenta en un rato.');
      }

      if (!response.ok && response.status >= 500 && attempt < MAX_ATTEMPTS) {
        this.logger.warn(`Steam respondio ${response.status} en ${path} (intento ${attempt}), reintentando`);
        await sleep(RETRY_DELAYS_MS[attempt - 1]);
        continue;
      }

      if (response.status >= 500) {
        throw new SteamServerError(`Steam respondio ${response.status} en ${path}`);
      }

      if (!response.ok) {
        const reason = await this.readSteamErrorReason(response);
        if (reason !== null) {
          throw new SteamAccessError(response.status, reason);
        }
        throw new ServiceUnavailableException(`Steam respondio ${response.status} en ${path}`);
      }

      return (await response.json()) as T;
    }

    // Inalcanzable: el bucle siempre retorna o lanza en el ultimo intento.
    throw new ServiceUnavailableException('Steam no responde ahora mismo. Intentalo mas tarde.');
  }

  /**
   * Un 4xx "de verdad" de Steam trae un cuerpo JSON con el motivo (ej.
   * `{"playerstats":{"error":"Profile is not public","success":false}}`).
   * Un bloqueo pasajero (WAF, rate limit por IP) no trae ese cuerpo. Sirve
   * para decidir si vale la pena reintentar.
   */
  private async readSteamErrorReason(response: Response): Promise<string | null> {
    try {
      const body = (await response.json()) as {
        playerstats?: { error?: string };
        response?: { error?: string };
      };
      return body?.playerstats?.error ?? body?.response?.error ?? null;
    } catch {
      return null;
    }
  }
}
