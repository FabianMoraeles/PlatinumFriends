import Link from 'next/link';
import { redirect } from 'next/navigation';
import type { CurrentUser, Goal, UserStats } from '@gc/types';
import { ActivityFeed } from '@/components/activity-feed';
import { GameCard, ProgressBar } from '@/components/game-card';
import { SignOutButton } from '@/components/auth-buttons';
import {
  ClockIcon,
  DiscordIcon,
  ExternalIcon,
  MedalIcon,
  PLATFORM_ICONS,
  SteamIcon,
  TargetIcon,
  TrophyIcon,
} from '@/components/icons';
import { Avatar } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { api } from '@/lib/api';
import { requireUser } from '@/lib/session';
import { formatDate, formatJoinDate, formatNumber, formatPlaytime } from '@/lib/utils';

export const metadata = { title: 'Mi perfil' };

export default async function DashboardPage() {
  const { user, accessToken } = await requireUser();

  if (!user.onboarded) {
    redirect('/onboarding');
  }

  const [stats, goals, recent, feed, steam, playstation] = await Promise.all([
    api.publicStats(user.username),
    api.goals(accessToken),
    api.myGames(accessToken, { limit: 6, sort: 'recent' }),
    api.feed(accessToken, 12),
    api.steamStatus(accessToken),
    api.playstationStatus(accessToken),
  ]);

  const activeGoals = goals.filter((goal) =>
    ['PLANNED', 'IN_PROGRESS', 'PAUSED'].includes(goal.status),
  );
  const isEmpty = (stats?.totalGames ?? 0) === 0;

  return (
    <div className="space-y-6">
      <ProfileHeader user={user} stats={stats} />

      {isEmpty ? (
        <GetStarted connected={steam.connected || playstation.connected} />
      ) : (
        <>
          <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <Stat
              icon={TrophyIcon}
              label="Completados"
              value={formatNumber(stats?.completedGames ?? 0)}
              hint={`de ${formatNumber(stats?.totalGames ?? 0)} juegos`}
            />
            <Stat
              icon={MedalIcon}
              label="Logros"
              value={formatNumber(stats?.achievementsUnlocked ?? 0)}
              hint={`de ${formatNumber(stats?.achievementsTotal ?? 0)}`}
            />
            <Stat
              icon={ClockIcon}
              label="Horas"
              value={formatPlaytime(stats?.playtimeMinutes ?? 0)}
              hint="en total"
            />
            <Stat
              icon={TargetIcon}
              label="Metas"
              value={formatNumber(activeGoals.length)}
              hint={`${formatNumber(stats?.completedGoals ?? 0)} cumplidas`}
            />
          </section>

          {activeGoals.length > 0 && (
            <Card>
              <CardHeader className="flex-row items-center justify-between">
                <div className="space-y-1.5">
                  <CardTitle>Metas en curso</CardTitle>
                  <CardDescription>Lo que te falta para cerrarlas.</CardDescription>
                </div>
                <Link href="/metas">
                  <Button variant="ghost" size="sm">
                    Ver todas
                  </Button>
                </Link>
              </CardHeader>
              <CardContent className="space-y-3">
                {activeGoals.slice(0, 3).map((goal) => (
                  <GoalPreview key={goal.id} goal={goal} />
                ))}
              </CardContent>
            </Card>
          )}

          {recent.items.length > 0 && (
            <section className="space-y-3">
              <div className="flex items-end justify-between">
                <h2 className="text-sm font-semibold text-ink-strong">Movimiento reciente</h2>
                <Link
                  href="/juegos"
                  className="text-sm text-muted transition-colors hover:text-ink"
                >
                  Ver biblioteca
                </Link>
              </div>
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {recent.items.slice(0, 3).map((userGame) => (
                  <GameCard key={userGame.id} userGame={userGame} />
                ))}
              </div>
            </section>
          )}
        </>
      )}

      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Tu circulo</CardTitle>
            <CardDescription>Lo que han completado los tuyos.</CardDescription>
          </CardHeader>
          <CardContent>
            <ActivityFeed events={feed} currentUserId={user.id} />
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex-row items-center justify-between">
            <div className="space-y-1.5">
              <CardTitle>Cuentas conectadas</CardTitle>
              <CardDescription>Tu cuenta es independiente de las plataformas.</CardDescription>
            </div>
            <Link href="/settings/integrations">
              <Button variant="ghost" size="sm">
                Gestionar
              </Button>
            </Link>
          </CardHeader>

          <CardContent className="space-y-2">
            <Connected
              icon={DiscordIcon}
              name="Discord"
              detail={
                user.identities.find((i) => i.provider === 'discord')?.providerUsername
                  ? `@${user.identities.find((i) => i.provider === 'discord')?.providerUsername}`
                  : 'Conectado'
              }
              badge="Acceso"
            />

            <SyncedPlatform
              icon={SteamIcon}
              name="Steam"
              pitch="Importa tu biblioteca y tus logros"
              connection={steam}
            />
            <SyncedPlatform
              icon={PLATFORM_ICONS.playstation}
              name="PlayStation"
              pitch="Importa tus trofeos y platinos"
              connection={playstation}
            />

            {(['xbox', 'nintendo'] as const).map((slug) => {
              const Icon = PLATFORM_ICONS[slug];
              const name = { xbox: 'Xbox', nintendo: 'Nintendo' }[slug];
              const games = stats?.byPlatform.find((row) => row.platform === slug);

              return (
                <div
                  key={slug}
                  className="flex items-center justify-between rounded-field border border-dashed border-line px-3.5 py-3"
                >
                  <div className="flex items-center gap-3">
                    <Icon className="h-[1.125rem] w-[1.125rem] text-muted/70" />
                    <div className="text-sm">
                      <p className="font-medium text-soft">{name}</p>
                      <p className="numeric text-xs text-muted">
                        {games ? `${games.games} juegos a mano` : 'Registro manual'}
                      </p>
                    </div>
                  </div>
                  <Badge tone="outline">Manual</Badge>
                </div>
              );
            })}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

function ProfileHeader({ user, stats }: { user: CurrentUser; stats: UserStats | null }) {
  return (
    <Card>
      <div aria-hidden className="h-20 bg-linear-to-br from-accent/28 via-accent/10 to-transparent" />

      <CardContent className="-mt-9 space-y-5 p-6">
        <div className="flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between">
          <div className="flex items-end gap-4">
            <Avatar src={user.avatarUrl} name={user.displayName} size={76} ring />
            <div className="space-y-1 pb-0.5">
              <h1 className="text-xl font-semibold tracking-tight text-ink-strong">
                {user.displayName}
              </h1>
              <p className="text-sm text-muted">
                @{user.username}
                <span className="mx-1.5 text-line-strong">&middot;</span>
                se unio en {formatJoinDate(user.createdAt)}
              </p>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-2">
            <Link href={`/u/${user.username}`}>
              <Button variant="ghost" size="sm">
                Ver publico
                <ExternalIcon className="h-3.5 w-3.5" />
              </Button>
            </Link>
            <Link href="/settings/profile">
              <Button variant="outline" size="sm">
                Editar
              </Button>
            </Link>
            <SignOutButton />
          </div>
        </div>

        {user.bio ? (
          <p className="max-w-xl text-sm leading-relaxed text-soft">{user.bio}</p>
        ) : (
          <p className="max-w-xl text-sm leading-relaxed text-muted">
            Todavia no has escrito una bio.{' '}
            <Link
              href="/settings/profile"
              className="text-accent-dim underline decoration-accent/30 underline-offset-4 hover:text-accent"
            >
              Anade una
            </Link>
            .
          </p>
        )}

        {stats && stats.platinumGames > 0 && (
          <div className="flex flex-wrap gap-2 border-t border-line pt-4">
            <Badge tone="accent">
              <TrophyIcon className="h-3.5 w-3.5" />
              {formatNumber(stats.platinumGames)} al 100%
            </Badge>
            {stats.byPlatform.slice(0, 3).map((row) => (
              <Badge key={row.platform} tone="outline">
                {row.name}: {row.completed}/{row.games}
              </Badge>
            ))}
          </div>
        )}
      </CardContent>
    </Card>
  );
}

function GoalPreview({ goal }: { goal: Goal }) {
  const userGame = goal.userGame;

  return (
    <Link href={`/juegos/${userGame.id}`} className="block space-y-1.5">
      <div className="flex items-baseline justify-between gap-3">
        <span className="truncate text-sm font-medium text-ink">{userGame.game.name}</span>
        <span className="numeric shrink-0 text-xs text-muted">
          {userGame.achievementsTotal > 0
            ? `${userGame.achievementsUnlocked} / ${userGame.achievementsTotal}`
            : userGame.platform.name}
        </span>
      </div>
      <ProgressBar value={userGame.completionPercentage} complete={userGame.completed} />
      {goal.remainingAchievements !== null && goal.remainingAchievements > 0 && (
        <p className="numeric text-xs text-muted">
          Te faltan {goal.remainingAchievements} logros
        </p>
      )}
    </Link>
  );
}

function GetStarted({ connected }: { connected: boolean }) {
  return (
    <Card>
      <CardContent className="space-y-4 px-6 py-12 text-center">
        <h2 className="text-base font-semibold text-ink-strong">Empieza por tu biblioteca</h2>
        <p className="mx-auto max-w-md text-sm leading-relaxed text-muted">
          {connected
            ? 'Ya tienes una cuenta vinculada. Lanza una sincronizacion para traer tus juegos y tus logros.'
            : 'Vincula Steam o PlayStation para importar todo de golpe, o anade juegos a mano.'}
        </p>
        <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
          <Link href="/settings/integrations">
            <Button size="sm">
              {connected ? 'Sincronizar' : 'Vincular una cuenta'}
            </Button>
          </Link>
          <Link href="/juegos/nuevo">
            <Button variant="outline" size="sm">
              Anadir a mano
            </Button>
          </Link>
        </div>
      </CardContent>
    </Card>
  );
}

/** Plataforma con integracion: su resumen si esta vinculada, o la invitacion a hacerlo. */
function SyncedPlatform({
  icon: Icon,
  name,
  pitch,
  connection,
}: {
  icon: (props: { className?: string }) => React.ReactNode;
  name: string;
  pitch: string;
  connection: { connected: boolean; importedGames: number; lastSyncAt: string | null };
}) {
  if (connection.connected) {
    const games = `${formatNumber(connection.importedGames)} juegos`;
    return (
      <Connected
        icon={Icon}
        name={name}
        detail={connection.lastSyncAt ? `${games} - ${formatDate(connection.lastSyncAt)}` : games}
        badge="Sincroniza"
      />
    );
  }

  return (
    <Link
      href="/settings/integrations"
      className="flex items-center justify-between rounded-field border border-dashed border-line px-3.5 py-3 transition-colors hover:border-line-strong"
    >
      <div className="flex items-center gap-3">
        <Icon className="h-[1.125rem] w-[1.125rem] text-muted/70" />
        <div className="text-sm">
          <p className="font-medium text-soft">{name}</p>
          <p className="text-xs text-muted">{pitch}</p>
        </div>
      </div>
      <Badge tone="accent">Vincular</Badge>
    </Link>
  );
}

function Connected({
  icon: Icon,
  name,
  detail,
  badge,
}: {
  icon: (props: { className?: string }) => React.ReactNode;
  name: string;
  detail: string;
  badge: string;
}) {
  return (
    <div className="flex items-center justify-between rounded-field border border-line bg-raised/60 px-3.5 py-3">
      <div className="flex min-w-0 items-center gap-3">
        <Icon className="h-[1.125rem] w-[1.125rem] shrink-0 text-accent" />
        <div className="min-w-0 text-sm">
          <p className="truncate font-medium text-ink">{name}</p>
          <p className="truncate text-xs text-muted">{detail}</p>
        </div>
      </div>
      <Badge tone="positive">{badge}</Badge>
    </div>
  );
}

function Stat({
  icon: Icon,
  label,
  value,
  hint,
}: {
  icon: (props: { className?: string }) => React.ReactNode;
  label: string;
  value: string;
  hint: string;
}) {
  return (
    <Card>
      <CardContent className="flex items-start justify-between gap-3 p-5 pt-5">
        <div className="min-w-0 space-y-0.5">
          <p className="numeric truncate text-[1.75rem] font-semibold leading-none tracking-tight text-ink-strong">
            {value}
          </p>
          <p className="pt-1.5 text-sm font-medium text-soft">{label}</p>
          <p className="numeric truncate text-xs text-muted">{hint}</p>
        </div>
        <Icon className="h-[1.125rem] w-[1.125rem] shrink-0 text-muted/60" />
      </CardContent>
    </Card>
  );
}
