import type { PlatformAchievement, PlatformGame, PlatformProfile } from '../platform-adapter';
import type {
  SteamOwnedGame,
  SteamPlayerAchievement,
  SteamPlayerSummary,
  SteamPlaytime,
  SteamStoreItem,
} from './steam.client';

/**
 * Traduce las estructuras de Steam a las del dominio.
 *
 * Es la frontera: por debajo se habla de `appid` y `playtime_forever`, por
 * encima solo de juegos y minutos. Sin logica de negocio y sin acceso a base
 * de datos, para que sea trivial de probar.
 */

/** Prefijo de las portadas supuestas, para saber cuales falta confirmar. */
export const GUESSED_COVER_PREFIX = 'https://cdn.cloudflare.steamstatic.com/steam/apps/';

/**
 * Portada supuesta a partir del appid. Vale para los juegos antiguos; los
 * nuevos llevan un hash en la ruta que solo conoce la tienda (`mapStoreCovers`).
 */
export function steamHeaderImage(appId: number): string {
  return `${GUESSED_COVER_PREFIX}${appId}/header.jpg`;
}

/** Juegos en comun necesarios para fiarse de la comparacion de horas. */
const MIN_SHARED_GAMES = 3;

/**
 * Horas de los juegos que no estan en la biblioteca (prestados por la familia).
 *
 * `played` es del dueno de la API key y Steam no dice quien es. Se reconoce
 * porque sus minutos coinciden con los de la biblioteca; si no es la misma
 * persona no se devuelve nada, para no apuntarle a uno las horas de otro. Se
 * tolera alguna diferencia por si esta jugando en ese momento.
 */
export function mapBorrowedPlaytimes(
  library: SteamPlaytime[],
  played: SteamPlaytime[],
): Map<string, number> {
  const minutes = new Map(played.map((game) => [game.appid, game.playtime_forever ?? 0]));
  const shared = library.filter((game) => game.playtime_forever && minutes.has(game.appid));
  const equal = shared.filter((game) => game.playtime_forever === minutes.get(game.appid));
  if (shared.length < MIN_SHARED_GAMES || equal.length < shared.length * 0.9) {
    return new Map();
  }

  for (const game of library) minutes.delete(game.appid);
  return new Map(
    [...minutes]
      .filter(([, playtime]) => playtime > 0)
      .map(([appId, playtime]): [string, number] => [String(appId), playtime]),
  );
}

/** Portadas reales segun la tienda, por appid. Omite los juegos que no tienen. */
export function mapStoreCovers(items: SteamStoreItem[]): Map<string, string> {
  const covers = new Map<string, string>();
  for (const { appid, assets } of items) {
    if (appid && assets?.header && assets.asset_url_format) {
      const path = assets.asset_url_format.replace('${FILENAME}', assets.header);
      covers.set(
        String(appid),
        `https://shared.akamai.steamstatic.com/store_item_assets/${path}`,
      );
    }
  }
  return covers;
}

export function mapProfile(summary: SteamPlayerSummary): PlatformProfile {
  return {
    externalUserId: summary.steamid,
    username: summary.personaname || null,
    avatarUrl: summary.avatarfull || null,
    profileUrl: summary.profileurl || null,
  };
}

export function mapGame(game: SteamOwnedGame): PlatformGame {
  return {
    externalGameId: String(game.appid),
    name: game.name?.trim() || `Steam app ${game.appid}`,
    // Steam cuenta en minutos, igual que nosotros.
    playtimeMinutes: Math.max(0, game.playtime_forever ?? 0),
    coverUrl: steamHeaderImage(game.appid),
    hasAchievements: game.has_community_visible_stats === true,
  };
}

export function mapGames(games: SteamOwnedGame[]): PlatformGame[] {
  return games.map(mapGame);
}

export function mapAchievement(achievement: SteamPlayerAchievement): PlatformAchievement {
  const unlocked = achievement.achieved === 1;

  return {
    externalAchievementId: achievement.apiname,
    name: achievement.name?.trim() || achievement.apiname,
    description: achievement.description?.trim() || null,
    iconUrl: null,
    // Steam solo marca como oculto en el esquema del juego, no aqui.
    hidden: false,
    unlocked,
    // unlocktime llega en segundos y vale 0 cuando el logro no esta conseguido.
    unlockedAt: unlocked && achievement.unlocktime > 0 ? new Date(achievement.unlocktime * 1000) : null,
  };
}

export function mapAchievements(achievements: SteamPlayerAchievement[]): PlatformAchievement[] {
  return achievements.map(mapAchievement);
}

/**
 * Extrae un SteamID64 de lo que pegue el usuario: el id suelto, una URL de
 * perfil, o una URL personalizada (que hay que resolver contra la API).
 */
export function parseSteamInput(
  raw: string,
): { kind: 'steamId'; steamId: string } | { kind: 'vanity'; vanity: string } | null {
  const input = raw.trim();
  if (!input) return null;

  if (isSteamId64(input)) {
    return { kind: 'steamId', steamId: input };
  }

  const profileMatch = /steamcommunity\.com\/profiles\/(\d{17})/i.exec(input);
  if (profileMatch) {
    return { kind: 'steamId', steamId: profileMatch[1] };
  }

  const vanityMatch = /steamcommunity\.com\/id\/([A-Za-z0-9_-]+)/i.exec(input);
  if (vanityMatch) {
    return { kind: 'vanity', vanity: vanityMatch[1] };
  }

  // Un handle suelto tambien vale como URL personalizada.
  if (/^[A-Za-z0-9_-]{2,32}$/.test(input)) {
    return { kind: 'vanity', vanity: input };
  }

  return null;
}

export function isSteamId64(value: string): boolean {
  // Los SteamID64 de cuentas individuales empiezan en 7656119...
  return /^7656119\d{10}$/.test(value);
}

/**
 * Extrae un appId de Steam de lo que pegue el usuario: el numero suelto o el
 * enlace de la tienda (`store.steampowered.com/app/<id>/...`).
 */
export function parseSteamAppId(raw: string): number | null {
  const input = raw.trim();
  if (/^\d+$/.test(input)) {
    return Number(input);
  }

  const match = /store\.steampowered\.com\/app\/(\d+)/i.exec(input);
  return match ? Number(match[1]) : null;
}
