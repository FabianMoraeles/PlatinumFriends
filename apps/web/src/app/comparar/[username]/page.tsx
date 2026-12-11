import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import type { ComparisonResult } from '@gc/types';
import { ArrowLeftIcon, PLATFORM_ICONS } from '@/components/icons';
import { FunFactsCard } from '@/components/fun-facts';
import { Avatar } from '@/components/ui/avatar';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { api, ApiError } from '@/lib/api';
import { requireUser } from '@/lib/session';
import { cn, formatNumber, formatPlaytime } from '@/lib/utils';

interface PageProps {
  params: Promise<{ username: string }>;
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { username } = await params;
  return { title: `Comparar con @${username}` };
}

export default async function ComparePage({ params }: PageProps) {
  const { accessToken } = await requireUser();
  const { username } = await params;

  let comparison: ComparisonResult;
  try {
    comparison = await api.compare(accessToken, username);
  } catch (error) {
    if (error instanceof ApiError && error.status === 404) {
      notFound();
    }
    throw error;
  }

  const { user, friend, totals } = comparison;

  return (
    <div className="mx-auto max-w-2xl space-y-4">
      <Link
        href="/circulo"
        className="inline-flex items-center gap-1.5 text-sm text-muted transition-colors hover:text-ink"
      >
        <ArrowLeftIcon className="h-4 w-4" />
        Mi circulo
      </Link>

      <Card>
        <CardContent className="p-6 pt-6">
          <div className="flex items-center justify-between gap-4">
            <Side user={user} align="start" />
            <span className="shrink-0 text-xs font-semibold uppercase tracking-widest text-muted">
              vs
            </span>
            <Side user={friend} align="end" />
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Totales</CardTitle>
        </CardHeader>
        <CardContent className="space-y-1">
          <Row label="Completados" a={totals.completedGames.user} b={totals.completedGames.friend} />
          <Row label="Al 100%" a={totals.platinumGames.user} b={totals.platinumGames.friend} />
          <Row
            label="Logros"
            a={totals.achievementsUnlocked.user}
            b={totals.achievementsUnlocked.friend}
          />
          <Row
            label="Horas"
            a={totals.playtimeMinutes.user}
            b={totals.playtimeMinutes.friend}
            format={formatPlaytime}
          />
          <Row
            label="% medio"
            a={totals.averageCompletion.user}
            b={totals.averageCompletion.friend}
            format={(value) => `${value}%`}
          />
        </CardContent>
      </Card>

      <div className="grid gap-4 sm:grid-cols-2">
        <FunFactsCard
          title={`Datos absurdos de ${user.displayName}`}
          stats={{
            playtimeMinutes: totals.playtimeMinutes.user,
            achievementsUnlocked: totals.achievementsUnlocked.user,
          }}
          seed={user.id}
        />
        <FunFactsCard
          title={`Datos absurdos de ${friend.displayName}`}
          stats={{
            playtimeMinutes: totals.playtimeMinutes.friend,
            achievementsUnlocked: totals.achievementsUnlocked.friend,
          }}
          seed={friend.id}
        />
      </div>

      {comparison.sharedGames.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle>Juegos en comun</CardTitle>
            <CardDescription>
              {comparison.sharedGames.length} juegos que teneis los dos.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-1.5">
            {comparison.sharedGames.slice(0, 20).map((shared) => {
              const Icon = PLATFORM_ICONS[shared.platform as keyof typeof PLATFORM_ICONS];
              return (
                <div
                  key={`${shared.game.id}-${shared.platform}`}
                  className="flex items-center gap-3 rounded-field border border-line px-3 py-2.5"
                >
                  <span
                    className={cn(
                      'numeric w-12 shrink-0 text-right text-sm font-medium',
                      shared.user.completed ? 'text-platinum' : 'text-muted',
                    )}
                  >
                    {Math.round(shared.user.completionPercentage)}%
                  </span>

                  <div className="flex min-w-0 flex-1 items-center gap-2">
                    {Icon && <Icon className="h-3.5 w-3.5 shrink-0 text-muted/60" />}
                    <span className="truncate text-sm text-ink">{shared.game.name}</span>
                  </div>

                  <span
                    className={cn(
                      'numeric w-12 shrink-0 text-sm font-medium',
                      shared.friend.completed ? 'text-platinum' : 'text-muted',
                    )}
                  >
                    {Math.round(shared.friend.completionPercentage)}%
                  </span>
                </div>
              );
            })}
          </CardContent>
        </Card>
      )}

      <div className="grid gap-4 sm:grid-cols-2">
        <GameList
          title={`Solo tu los completaste`}
          games={comparison.onlyUserCompleted}
          empty="Nada que le eches en cara todavia."
        />
        <GameList
          title={`Solo ${friend.displayName}`}
          games={comparison.onlyFriendCompleted}
          empty="Nada que envidiarle."
        />
      </div>
    </div>
  );
}

function Side({
  user,
  align,
}: {
  user: ComparisonResult['user'];
  align: 'start' | 'end';
}) {
  return (
    <Link
      href={`/u/${user.username}`}
      className={cn(
        'flex min-w-0 flex-1 items-center gap-3',
        align === 'end' && 'flex-row-reverse text-right',
      )}
    >
      <Avatar src={user.avatarUrl} name={user.displayName} size={44} />
      <div className="min-w-0">
        <p className="truncate text-sm font-medium text-ink">{user.displayName}</p>
        <p className="truncate text-xs text-muted">@{user.username}</p>
      </div>
    </Link>
  );
}

function Row({
  label,
  a,
  b,
  format = formatNumber,
}: {
  label: string;
  a: number;
  b: number;
  format?: (value: number) => string;
}) {
  const total = a + b;
  const share = total === 0 ? 50 : (a / total) * 100;

  return (
    <div className="space-y-1.5 py-2">
      <div className="flex items-center justify-between gap-3 text-sm">
        <span className={cn('numeric font-medium', a >= b ? 'text-ink' : 'text-muted')}>
          {format(a)}
        </span>
        <span className="text-xs text-muted">{label}</span>
        <span className={cn('numeric font-medium', b >= a ? 'text-ink' : 'text-muted')}>
          {format(b)}
        </span>
      </div>

      <div className="flex h-1.5 overflow-hidden rounded-full bg-overlay">
        <div className="bg-accent transition-[width]" style={{ width: `${share}%` }} />
        <div className="flex-1 bg-platinum-dim/40" />
      </div>
    </div>
  );
}

function GameList({
  title,
  games,
  empty,
}: {
  title: string;
  games: ComparisonResult['onlyUserCompleted'];
  empty: string;
}) {
  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-sm">{title}</CardTitle>
      </CardHeader>
      <CardContent>
        {games.length === 0 ? (
          <p className="text-sm text-muted">{empty}</p>
        ) : (
          <ul className="space-y-1">
            {games.slice(0, 12).map((game) => (
              <li key={game.id} className="truncate text-sm text-soft">
                {game.name}
              </li>
            ))}
            {games.length > 12 && (
              <li className="numeric text-xs text-muted">y {games.length - 12} mas</li>
            )}
          </ul>
        )}
      </CardContent>
    </Card>
  );
}
