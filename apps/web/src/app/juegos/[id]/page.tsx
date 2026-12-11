import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import type { AchievementProgress } from '@gc/types';
import { CoverImage } from '@/components/cover-image';
import { ProgressBar } from '@/components/game-card';
import { GameActions } from '@/components/game-actions';
import { ArrowLeftIcon, CheckIcon, ClockIcon, PLATFORM_ICONS, TrophyIcon } from '@/components/icons';
import { LockedAchievement } from '@/components/locked-achievement';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { api } from '@/lib/api';
import { completionTypeLabel, TROPHY_TIER_LABELS } from '@/lib/completion';
import { getCurrentUser } from '@/lib/session';
import { formatDate, formatPlaytime } from '@/lib/utils';

interface PageProps {
  params: Promise<{ id: string }>;
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { id } = await params;
  const userGame = await api.userGame(id);
  return { title: userGame?.game.name ?? 'Juego no encontrado' };
}

export default async function UserGamePage({ params }: PageProps) {
  const { id } = await params;
  const [userGame, viewer] = await Promise.all([api.userGame(id), getCurrentUser()]);

  if (!userGame) {
    notFound();
  }

  const PlatformIcon = PLATFORM_ICONS[userGame.platform.slug as keyof typeof PLATFORM_ICONS];
  const unlocked = userGame.achievements.filter((a) => a.unlocked);
  const locked = userGame.achievements.filter((a) => !a.unlocked);
  const hasAchievements = userGame.achievements.length > 0;

  return (
    <div className="mx-auto max-w-3xl space-y-4">
      <Link
        href="/juegos"
        className="inline-flex items-center gap-1.5 text-sm text-muted transition-colors hover:text-ink"
      >
        <ArrowLeftIcon className="h-4 w-4" />
        Mis juegos
      </Link>

      <Card>
        {userGame.game.coverUrl && (
          <div className="relative aspect-[460/215] max-h-56 overflow-hidden">
            <CoverImage src={userGame.game.coverUrl} className="h-full w-full object-cover" />
            <div className="absolute inset-0 bg-linear-to-t from-surface via-surface/40 to-transparent" />
          </div>
        )}

        <CardContent className={userGame.game.coverUrl ? '-mt-12 space-y-4 p-6' : 'space-y-4 p-6 pt-6'}>
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="space-y-2">
              <h1 className="text-2xl font-semibold tracking-tight text-ink-strong">
                {userGame.game.name}
              </h1>
              <div className="flex flex-wrap items-center gap-2">
                <Badge tone="neutral">
                  {PlatformIcon && <PlatformIcon className="h-3.5 w-3.5" />}
                  {userGame.platform.name}
                </Badge>
                <Badge tone="outline">
                  <ClockIcon className="h-3.5 w-3.5" />
                  {formatPlaytime(userGame.playtimeMinutes)}
                </Badge>
                {userGame.completed && (
                  <Badge tone="accent">
                    <TrophyIcon className="h-3.5 w-3.5" />
                    {completionTypeLabel(userGame.completionType)}
                    {userGame.completedAt ? ` - ${formatDate(userGame.completedAt)}` : ''}
                  </Badge>
                )}
                {userGame.source !== 'MANUAL' && (
                  <Badge tone="outline">Desde {userGame.platform.name}</Badge>
                )}
              </div>
            </div>
          </div>

          {hasAchievements && (
            <div className="space-y-2">
              <ProgressBar
                value={userGame.completionPercentage}
                complete={userGame.completed}
                className="h-2"
              />
              <div className="flex items-center justify-between text-sm">
                <span className="numeric text-muted">
                  {userGame.achievementsUnlocked} de {userGame.achievementsTotal} logros
                </span>
                <span className="numeric font-medium text-ink">
                  {Math.round(userGame.completionPercentage)}%
                </span>
              </div>
            </div>
          )}

          {userGame.completionCriteria && (
            <div className="rounded-field border border-line bg-raised/60 px-3.5 py-2.5">
              <p className="text-xs text-muted">Criterio de completado</p>
              <p className="text-sm text-ink">{userGame.completionCriteria}</p>
            </div>
          )}

          {userGame.notes && <p className="text-sm leading-relaxed text-soft">{userGame.notes}</p>}

          {viewer && <GameActions userGame={userGame} />}
        </CardContent>
      </Card>

      {hasAchievements ? (
        <div className="grid gap-4 lg:grid-cols-2">
          <AchievementList
            title="Conseguidos"
            count={unlocked.length}
            achievements={unlocked}
            unlocked
          />
          <AchievementList
            title="Te faltan"
            count={locked.length}
            achievements={locked}
            unlocked={false}
            gameName={userGame.game.name}
            userGameId={userGame.id}
          />
        </div>
      ) : (
        <Card>
          <CardContent className="p-6 pt-6 text-sm leading-relaxed text-muted">
            {userGame.source !== 'MANUAL'
              ? `Este juego no expone logros en ${userGame.platform.name}, o todavia no se ha sincronizado.`
              : 'Esta plataforma no expone logros por API. Aqui el completado lo decides tu.'}
          </CardContent>
        </Card>
      )}
    </div>
  );
}

/** "Oro - 12.3% lo tiene". Null donde la plataforma no da estos datos. */
function trophyFacts({ tier, globalPercentage }: AchievementProgress): string | null {
  const facts = [
    tier && TROPHY_TIER_LABELS[tier],
    globalPercentage !== null && `${globalPercentage}% lo tiene`,
  ].filter(Boolean);
  return facts.length > 0 ? facts.join(' - ') : null;
}

function AchievementList({
  title,
  count,
  achievements,
  unlocked,
  gameName,
  userGameId,
}: {
  title: string;
  count: number;
  achievements: AchievementProgress[];
  unlocked: boolean;
  gameName?: string;
  userGameId?: string;
}) {
  if (count === 0) return null;

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center justify-between text-sm">
          <span className="flex items-center gap-2">
            {unlocked ? (
              <CheckIcon className="h-4 w-4 text-positive" />
            ) : (
              <TrophyIcon className="h-4 w-4 text-muted" />
            )}
            {title}
          </span>
          <span className="numeric text-muted">{count}</span>
        </CardTitle>
      </CardHeader>

      <CardContent className="max-h-96 space-y-2 overflow-y-auto">
        {achievements.map((achievement) =>
          unlocked ? (
            <div key={achievement.id} className="rounded-field border border-line bg-raised/50 px-3 py-2">
              <p className="text-sm font-medium text-ink">{achievement.name}</p>
              {achievement.description && (
                <p className="text-xs leading-relaxed text-muted">{achievement.description}</p>
              )}
              {(achievement.unlockedAt || achievement.tier) && (
                <p className="numeric pt-0.5 text-[0.6875rem] text-muted/80">
                  {[trophyFacts(achievement), achievement.unlockedAt && formatDate(achievement.unlockedAt)]
                    .filter(Boolean)
                    .join(' - ')}
                </p>
              )}
            </div>
          ) : (
            <LockedAchievement
              key={achievement.id}
              userGameId={userGameId ?? ''}
              gameName={gameName ?? ''}
              name={achievement.name}
              description={achievement.description}
              facts={trophyFacts(achievement)}
            />
          ),
        )}
      </CardContent>
    </Card>
  );
}
