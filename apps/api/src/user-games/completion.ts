import { CompletionType } from '@gc/database';

/**
 * Regla de completado.
 *
 * Internamente solo existe "completed". Que se llame platino, 100% o
 * "me lo pase" es cosa de la plataforma y de la interfaz, tal y como pide la
 * seccion 7 de la propuesta.
 */

export interface AchievementTally {
  unlocked: number;
  total: number;
  /** Fecha del ultimo logro conseguido: es cuando realmente se completo. */
  lastUnlockedAt?: Date | null;
  /**
   * Trofeo de platino. Undefined si la plataforma no tiene; null si el juego en
   * concreto no lo trae (pasa en juegos pequenos de PlayStation).
   */
  platinum?: { unlocked: boolean; unlockedAt: Date | null } | null;
}

export interface CompletionSnapshot {
  achievementsUnlocked: number;
  achievementsTotal: number;
  completionPercentage: number;
  completed: boolean;
  completedAt: Date | null;
  completionType: CompletionType | null;
}

/** Estado previo del juego, para no perder lo que el usuario puso a mano. */
export interface PreviousCompletion {
  completed: boolean;
  completedAt: Date | null;
  completionType: CompletionType | null;
}

/**
 * PlayStation entrega un trofeo de platino de verdad; el resto de plataformas
 * solo tienen "todos los logros".
 */
export function completionTypeFor(platformSlug: string): CompletionType {
  return platformSlug === 'playstation'
    ? CompletionType.PLATINUM
    : CompletionType.PLATFORM_100_PERCENT;
}

/**
 * Calcula el estado de completado a partir de los logros importados.
 *
 * Un juego sin logros nunca se marca ni se desmarca automaticamente: no hay
 * forma de saberlo desde la API, asi que se respeta lo que dijera el usuario.
 */
export function completionFromAchievements(
  tally: AchievementTally,
  platformSlug: string,
  previous: PreviousCompletion,
): CompletionSnapshot {
  const total = Math.max(0, tally.total);
  const unlocked = Math.min(Math.max(0, tally.unlocked), total);

  if (total === 0) {
    return {
      achievementsUnlocked: 0,
      achievementsTotal: 0,
      completionPercentage: previous.completed ? 100 : 0,
      completed: previous.completed,
      completedAt: previous.completedAt,
      completionType: previous.completionType,
    };
  }

  const percentage = round2((unlocked / total) * 100);

  // Con platino de verdad, manda el platino y no el 100%: los trofeos de un DLC
  // no hacen falta para conseguirlo, y anadirlos despues no lo quita.
  if (tally.platinum?.unlocked) {
    return {
      achievementsUnlocked: unlocked,
      achievementsTotal: total,
      completionPercentage: percentage,
      completed: true,
      completedAt: tally.platinum.unlockedAt ?? previous.completedAt ?? new Date(),
      completionType: CompletionType.PLATINUM,
    };
  }

  const completed = unlocked === total;

  if (!completed) {
    return {
      achievementsUnlocked: unlocked,
      achievementsTotal: total,
      completionPercentage: percentage,
      // Si antes estaba al 100% y ahora no, el juego amplio sus logros:
      // deja de estar completado y se pierde la fecha.
      completed: false,
      completedAt: null,
      completionType: null,
    };
  }

  return {
    achievementsUnlocked: unlocked,
    achievementsTotal: total,
    completionPercentage: 100,
    completed: true,
    // Se conserva la fecha original si ya estaba completado, para que
    // resincronizar no reescriba la historia.
    completedAt: previous.completedAt ?? tally.lastUnlockedAt ?? new Date(),
    completionType:
      tally.platinum === null ? CompletionType.PLATFORM_100_PERCENT : completionTypeFor(platformSlug),
  };
}

function round2(value: number): number {
  return Math.round(value * 100) / 100;
}

/** Etiqueta que ve el usuario segun la plataforma. */
export function completionLabel(platformSlug: string): string {
  switch (platformSlug) {
    case 'playstation':
      return 'Platino';
    case 'steam':
    case 'xbox':
      return '100% de logros';
    default:
      return 'Completado';
  }
}
