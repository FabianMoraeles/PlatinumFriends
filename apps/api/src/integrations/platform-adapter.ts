/**
 * Contrato que cumple cualquier plataforma de la que se importen datos.
 *
 * Estos tipos son de Game Circle, no de Steam. Un adaptador traduce lo que
 * devuelve su API a estas formas, y a partir de aqui el resto de la aplicacion
 * no sabe de donde vino el dato. Anadir PlayStation o Xbox manana significa
 * escribir otro adaptador, no tocar el dominio.
 */

export interface PlatformProfile {
  externalUserId: string;
  username: string | null;
  avatarUrl: string | null;
  profileUrl: string | null;
}

export interface PlatformGame {
  /** Id del juego en la plataforma (appId en Steam). */
  externalGameId: string;
  name: string;
  /** Null cuando la plataforma no informa de las horas (juegos de PS3, por ejemplo). */
  playtimeMinutes: number | null;
  coverUrl: string | null;
  /** False cuando la plataforma sabe que ese juego no expone logros. */
  hasAchievements: boolean;
  /**
   * Cuenta de logros, si ya viene en el listado. Permite saber que juegos
   * cambiaron sin preguntar por cada uno.
   */
  tally?: { unlocked: number; total: number };
}

export type PlatformTrophyTier = 'BRONZE' | 'SILVER' | 'GOLD' | 'PLATINUM';

export interface PlatformAchievement {
  externalAchievementId: string;
  name: string;
  description: string | null;
  iconUrl: string | null;
  hidden: boolean;
  unlocked: boolean;
  unlockedAt: Date | null;
  /** Solo PlayStation. */
  tier?: PlatformTrophyTier | null;
  /** Porcentaje de jugadores que lo tienen, si la plataforma lo da. */
  globalPercentage?: number | null;
}

/**
 * Resultado de pedir los logros de un juego. Se distingue "sin logros" de
 * "no pudimos leerlos": lo primero es un dato, lo segundo un fallo que no
 * debe hacerse pasar por un 0%.
 */
export type AchievementsResult =
  | { kind: 'ok'; achievements: PlatformAchievement[]; gameName?: string | null }
  | { kind: 'unsupported' }
  | { kind: 'unavailable'; reason: string }
  /** Se acabo el cupo de peticiones: hay que parar y seguir en otro momento. */
  | { kind: 'rateLimited'; reason: string };

export interface GamingPlatformAdapter {
  /** Slug de la plataforma en la tabla `platforms`. */
  readonly platformSlug: string;

  getProfile(externalUserId: string): Promise<PlatformProfile>;

  getGames(externalUserId: string): Promise<PlatformGame[]>;

  getAchievements(externalUserId: string, externalGameId: string): Promise<AchievementsResult>;
}
