import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ActivityFeed } from '@/components/activity-feed';
import { FunFactsCard } from '@/components/fun-facts';
import { GameCard } from '@/components/game-card';
import { ClockIcon, MedalIcon, TrophyIcon } from '@/components/icons';
import { Pager } from '@/components/pager';
import { Avatar } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { api } from '@/lib/api';
import { getCurrentUser } from '@/lib/session';
import { formatJoinDate, formatNumber, formatPlaytime } from '@/lib/utils';

const COMPLETED_PAGE_SIZE = 12;

interface PageProps {
  params: Promise<{ username: string }>;
  searchParams: Promise<{ pagina?: string }>;
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { username } = await params;
  const profile = await api.publicProfile(username);

  if (!profile) {
    return { title: 'Perfil no encontrado' };
  }

  return {
    title: `${profile.displayName} (@${profile.username})`,
    description: profile.bio ?? `Perfil de ${profile.displayName} en Game Circle.`,
  };
}

export default async function PublicProfilePage({ params, searchParams }: PageProps) {
  const { username } = await params;
  const { pagina } = await searchParams;
  const profile = await api.publicProfile(username);

  if (!profile) {
    notFound();
  }

  const currentPage = Math.max(Number(pagina) || 1, 1);
  const completedFilters = {
    completed: true,
    sort: 'recent',
    limit: COMPLETED_PAGE_SIZE,
    page: currentPage,
  } as const;

  const [stats, completed, activity, viewer] = await Promise.all([
    api.publicStats(profile.username),
    api.publicGames(profile.username, completedFilters),
    api.userActivity(profile.username),
    getCurrentUser(),
  ]);

  const isMe = viewer?.id === profile.id;
  const completedTotalPages = Math.max(Math.ceil(completed.total / completed.pageSize), 1);

  return (
    <div className="mx-auto max-w-3xl space-y-4">
      <Card>
        <div aria-hidden className="h-20 bg-linear-to-br from-accent/28 via-accent/10 to-transparent" />

        <CardContent className="-mt-9 space-y-4 p-6">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div className="flex items-end gap-4">
              <Avatar src={profile.avatarUrl} name={profile.displayName} size={76} ring />
              <div className="space-y-1 pb-0.5">
                <h1 className="text-xl font-semibold tracking-tight text-ink-strong">
                  {profile.displayName}
                </h1>
                <p className="text-sm text-muted">
                  @{profile.username}
                  <span className="mx-1.5 text-line-strong">&middot;</span>
                  se unio en {formatJoinDate(profile.createdAt)}
                </p>
              </div>
            </div>

            {viewer && !isMe && (
              <Link href={`/comparar/${profile.username}`}>
                <Button variant="outline" size="sm">
                  Comparar con el mio
                </Button>
              </Link>
            )}
          </div>

          {profile.bio && (
            <p className="max-w-xl text-sm leading-relaxed text-soft">{profile.bio}</p>
          )}

          {stats && stats.platinumGames > 0 && (
            <div className="flex flex-wrap gap-2 border-t border-line pt-4">
              <Badge tone="accent">
                <TrophyIcon className="h-3.5 w-3.5" />
                {formatNumber(stats.platinumGames)} al 100%
              </Badge>
              {stats.byPlatform.map((row) => (
                <Badge key={row.platform} tone="outline">
                  {row.name}: {row.completed}/{row.games}
                </Badge>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      <div className="grid gap-4 sm:grid-cols-3">
        <PublicStat
          icon={TrophyIcon}
          label="Completados"
          value={formatNumber(stats?.completedGames ?? 0)}
        />
        <PublicStat
          icon={MedalIcon}
          label="Logros"
          value={formatNumber(stats?.achievementsUnlocked ?? 0)}
        />
        <PublicStat
          icon={ClockIcon}
          label="Horas"
          value={formatPlaytime(stats?.playtimeMinutes ?? 0)}
        />
      </div>

      <FunFactsCard
        title="Datos absurdos"
        stats={{
          playtimeMinutes: stats?.playtimeMinutes ?? 0,
          achievementsUnlocked: stats?.achievementsUnlocked ?? 0,
        }}
        seed={profile.id}
      />

      {completed.items.length > 0 ? (
        <section className="space-y-3">
          <div className="flex items-end justify-between">
            <h2 className="text-sm font-semibold text-ink-strong">Ultimos completados</h2>
            <span className="numeric text-sm text-muted">{completed.total}</span>
          </div>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {completed.items.map((userGame) => (
              <GameCard key={userGame.id} userGame={userGame} />
            ))}
          </div>
          <Pager
            page={currentPage}
            totalPages={completedTotalPages}
            hrefForPage={(target) =>
              `/u/${profile.username}${target > 1 ? `?pagina=${target}` : ''}`
            }
          />
        </section>
      ) : (
        <Card>
          <CardContent className="p-6 pt-6 text-sm leading-relaxed text-muted">
            {isMe
              ? 'Todavia no has completado nada. Vincula Steam o PlayStation, o anade un juego a mano.'
              : 'Todavia no ha completado ningun juego.'}
          </CardContent>
        </Card>
      )}

      {activity.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle>Actividad</CardTitle>
          </CardHeader>
          <CardContent>
            <ActivityFeed events={activity} currentUserId={viewer?.id} />
          </CardContent>
        </Card>
      )}
    </div>
  );
}

function PublicStat({
  icon: Icon,
  label,
  value,
}: {
  icon: (props: { className?: string }) => React.ReactNode;
  label: string;
  value: string;
}) {
  return (
    <Card>
      <CardContent className="flex items-center justify-between gap-3 p-5 pt-5">
        <div className="min-w-0">
          <p className="numeric truncate text-2xl font-semibold leading-none tracking-tight text-ink-strong">
            {value}
          </p>
          <p className="pt-1.5 text-xs text-muted">{label}</p>
        </div>
        <Icon className="h-4 w-4 shrink-0 text-muted/60" />
      </CardContent>
    </Card>
  );
}
