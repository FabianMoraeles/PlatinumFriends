import Link from 'next/link';
import type { UserGameSummary } from '@gc/types';
import { CoverImage } from '@/components/cover-image';
import { PLATFORM_ICONS, TrophyIcon } from '@/components/icons';
import { Badge } from '@/components/ui/badge';
import { Card } from '@/components/ui/card';
import { cn, formatPlaytime } from '@/lib/utils';
import { completionLabel } from '@/lib/completion';

export function GameCard({ userGame }: { userGame: UserGameSummary }) {
  const PlatformIcon = PLATFORM_ICONS[userGame.platform.slug as keyof typeof PLATFORM_ICONS];
  const hasAchievements = userGame.achievementsTotal > 0;

  return (
    <Link href={`/juegos/${userGame.id}`} className="group block">
      <Card className="h-full transition-colors hover:border-line-strong">
        <div className="relative aspect-[460/215] overflow-hidden bg-raised">
          <CoverImage
            src={userGame.game.coverUrl}
            className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
            fallback={
              <div className="grid h-full w-full place-items-center text-muted/50">
                {PlatformIcon ? <PlatformIcon className="h-8 w-8" /> : null}
              </div>
            }
          />

          {userGame.completed && (
            <span className="absolute right-2 top-2 flex items-center gap-1 rounded-full bg-canvas/85 px-2 py-1 text-[0.625rem] font-semibold text-platinum backdrop-blur">
              <TrophyIcon className="h-3 w-3" />
              {/* Hay juegos de PlayStation sin platino: ahi lo conseguido es el 100%. */}
              {userGame.completionType === 'PLATFORM_100_PERCENT'
                ? '100%'
                : completionLabel(userGame.platform.slug)}
            </span>
          )}
        </div>

        <div className="space-y-2.5 p-4">
          <div className="flex items-start justify-between gap-2">
            <h3 className="line-clamp-2 text-sm font-medium leading-snug text-ink">
              {userGame.game.name}
            </h3>
            {PlatformIcon && <PlatformIcon className="mt-0.5 h-4 w-4 shrink-0 text-muted/70" />}
          </div>

          {hasAchievements ? (
            <div className="space-y-1.5">
              <ProgressBar value={userGame.completionPercentage} complete={userGame.completed} />
              <div className="flex items-center justify-between text-xs text-muted">
                <span className="numeric">
                  {userGame.achievementsUnlocked} / {userGame.achievementsTotal} logros
                </span>
                <span className="numeric">{Math.round(userGame.completionPercentage)}%</span>
              </div>
            </div>
          ) : (
            <p className="text-xs text-muted">Sin logros en esta plataforma</p>
          )}

          <div className="flex items-center justify-between gap-2 pt-0.5">
            <span className="numeric text-xs text-muted">
              {formatPlaytime(userGame.playtimeMinutes)}
            </span>
            {userGame.goal && userGame.goal.status !== 'COMPLETED' && (
              <Badge tone="accent">Meta activa</Badge>
            )}
          </div>
        </div>
      </Card>
    </Link>
  );
}

export function ProgressBar({
  value,
  complete = false,
  className,
}: {
  value: number;
  complete?: boolean;
  className?: string;
}) {
  const clamped = Math.max(0, Math.min(100, value));

  return (
    <div
      className={cn('h-1.5 w-full overflow-hidden rounded-full bg-overlay', className)}
      role="progressbar"
      aria-valuenow={Math.round(clamped)}
      aria-valuemin={0}
      aria-valuemax={100}
    >
      <div
        className={cn(
          'h-full rounded-full transition-[width] duration-500',
          complete ? 'bg-platinum' : 'bg-accent',
        )}
        style={{ width: `${clamped}%` }}
      />
    </div>
  );
}
