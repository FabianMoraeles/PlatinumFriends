import type { CompletionType, PlatformSlug, TrophyTier } from '@gc/types';

/**
 * Terminologia por plataforma (seccion 7 de la propuesta): internamente todo
 * es "completado", pero cada plataforma lo llama de una forma.
 */
export function completionLabel(platform: PlatformSlug | string): string {
  switch (platform) {
    case 'playstation':
      return 'Platino';
    case 'steam':
    case 'xbox':
      return '100%';
    default:
      return 'Completado';
  }
}

export function completionTypeLabel(type: CompletionType | null): string {
  switch (type) {
    case 'PLATINUM':
      return 'Platino';
    case 'PLATFORM_100_PERCENT':
      return '100% de logros';
    case 'STORY':
      return 'Historia';
    case 'CUSTOM':
      return 'Criterio propio';
    default:
      return 'Completado';
  }
}

export const TROPHY_TIER_LABELS: Record<TrophyTier, string> = {
  BRONZE: 'Bronce',
  SILVER: 'Plata',
  GOLD: 'Oro',
  PLATINUM: 'Platino',
};

export const GOAL_STATUS_LABELS: Record<string, string> = {
  PLANNED: 'Pendiente',
  IN_PROGRESS: 'En curso',
  PAUSED: 'En pausa',
  COMPLETED: 'Completada',
  ABANDONED: 'Abandonada',
};
