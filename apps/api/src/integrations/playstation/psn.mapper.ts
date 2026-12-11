import type { TitleThinTrophy, TrophyCounts, TrophyTitle, TrophyType, UserThinTrophy } from 'psn-api';
import type { PlatformAchievement, PlatformGame, PlatformTrophyTier } from '../platform-adapter';
import type { PsnPlayedGame, PsnServiceName } from './psn.client';

/** Traduce las estructuras de PlayStation a las del dominio. Sin red ni base de datos. */

const TIERS: Record<TrophyType, PlatformTrophyTier> = {
  bronze: 'BRONZE',
  silver: 'SILVER',
  gold: 'GOLD',
  platinum: 'PLATINUM',
};

/**
 * Para pedir los trofeos de un juego hace falta saber si es de PS5 (`trophy2`)
 * o anterior (`trophy`), asi que viaja dentro del id externo.
 */
export function toExternalGameId(
  title: Pick<TrophyTitle, 'npServiceName' | 'npCommunicationId'>,
): string {
  return `${title.npServiceName}:${title.npCommunicationId}`;
}

export function parseExternalGameId(
  externalGameId: string,
): { npServiceName: PsnServiceName; npCommunicationId: string } | null {
  const match = /^(trophy2?):(.+)$/.exec(externalGameId);
  return match
    ? { npServiceName: match[1] as PsnServiceName, npCommunicationId: match[2] }
    : null;
}

/**
 * Minutos jugados por lista de trofeos. Las versiones de PS4 y PS5 que comparten
 * lista se suman. Lo que no llega al minuto se omite: no es dato suficiente
 * para pisar unas horas puestas a mano.
 */
export function mapPlaytimes(
  played: Pick<PsnPlayedGame, 'titleId' | 'playDuration'>[],
  trophySets: ReadonlyMap<string, string>,
): Map<string, number> {
  const seconds = new Map<string, number>();
  for (const { titleId, playDuration } of played) {
    const externalGameId = trophySets.get(titleId);
    if (externalGameId) {
      seconds.set(
        externalGameId,
        (seconds.get(externalGameId) ?? 0) + parseDurationSeconds(playDuration),
      );
    }
  }

  return new Map(
    [...seconds]
      .map(([id, total]): [string, number] => [id, Math.floor(total / 60)])
      .filter(([, minutes]) => minutes > 0),
  );
}

/** Duracion ISO 8601, como `PT24H53M18S`. Cero si no se entiende. */
function parseDurationSeconds(value: string | undefined): number {
  const match = /^P(?:(\d+)D)?(?:T(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)(?:\.\d+)?S)?)?$/.exec(value ?? '');
  if (!match) return 0;
  const [days, hours, minutes, seconds] = match.slice(1).map((part) => Number(part ?? 0));
  return ((days * 24 + hours) * 60 + minutes) * 60 + seconds;
}

export function mapTitle(
  title: TrophyTitle,
  playtimes: ReadonlyMap<string, number> = new Map(),
): PlatformGame {
  const externalGameId = toExternalGameId(title);

  return {
    externalGameId,
    name: title.trophyTitleName?.trim() || title.npCommunicationId,
    playtimeMinutes: playtimes.get(externalGameId) ?? null,
    coverUrl: secureUrl(title.trophyTitleIconUrl),
    hasAchievements: true,
    tally: { unlocked: countOf(title.earnedTrophies), total: countOf(title.definedTrophies) },
  };
}

export function mapTrophies(
  catalog: TitleThinTrophy[],
  earned: UserThinTrophy[],
): PlatformAchievement[] {
  const progress = new Map(earned.map((trophy) => [trophy.trophyId, trophy]));

  return catalog.map((trophy) => {
    const mine = progress.get(trophy.trophyId);
    const unlocked = mine?.earned === true;

    return {
      externalAchievementId: String(trophy.trophyId),
      name: trophy.trophyName?.trim() || 'Trofeo oculto',
      description: trophy.trophyDetail?.trim() || null,
      iconUrl: secureUrl(trophy.trophyIconUrl),
      hidden: trophy.trophyHidden,
      unlocked,
      unlockedAt: unlocked ? parseDate(mine?.earnedDateTime) : null,
      tier: TIERS[trophy.trophyType],
      globalPercentage: parsePercentage(mine?.trophyEarnedRate),
    };
  });
}

/** Sony todavia sirve algunas imagenes con http, que el navegador bloquea en una web https. */
export function secureUrl(url: string | null | undefined): string | null {
  return url ? url.replace(/^http:\/\//, 'https://') : null;
}

function countOf(counts: TrophyCounts): number {
  return counts.bronze + counts.silver + counts.gold + counts.platinum;
}

function parseDate(value: string | undefined): Date | null {
  if (!value) return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}

function parsePercentage(value: string | undefined): number | null {
  const parsed = Number.parseFloat(value ?? '');
  return Number.isFinite(parsed) ? parsed : null;
}
