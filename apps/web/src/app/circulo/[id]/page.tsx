import Link from 'next/link';
import { notFound } from 'next/navigation';
import type { RankingMetric } from '@gc/types';
import { AddCircleMemberForm } from '@/components/social-forms';
import { ArrowLeftIcon, ClockIcon, MedalIcon, TrophyIcon } from '@/components/icons';
import { FunFactsCard } from '@/components/fun-facts';
import { Avatar } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { api } from '@/lib/api';
import { requireUser } from '@/lib/session';
import { cn, formatNumber, formatPlaytime } from '@/lib/utils';

interface PageProps {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ ranking?: string }>;
}

/**
 * Varios rankings independientes en vez de uno solo (seccion 17): un unico
 * marcador de "mas completados" premiaria terminar juegos de dos horas.
 */
const RANKINGS: Array<{ key: RankingMetric; label: string }> = [
  { key: 'completedGames', label: 'Completados' },
  { key: 'platinumGames', label: 'Al 100%' },
  { key: 'achievementsUnlocked', label: 'Logros' },
  { key: 'playtimeMinutes', label: 'Horas' },
  { key: 'completedGoals', label: 'Metas cumplidas' },
  { key: 'averageCompletion', label: '% medio' },
];

export default async function CircleDetailPage({ params, searchParams }: PageProps) {
  const { accessToken } = await requireUser();
  const [{ id }, { ranking }] = await Promise.all([params, searchParams]);

  const metric = (RANKINGS.find((r) => r.key === ranking)?.key ?? 'completedGames') as RankingMetric;
  const circle = await api.circle(accessToken, id);

  if (!circle) {
    notFound();
  }

  const rankings = await api.circleRankings(accessToken, id, metric);
  const canInvite = circle.role === 'OWNER' || circle.role === 'ADMIN';

  const circleStats = circle.members.reduce(
    (acc, member) => ({
      playtimeMinutes: acc.playtimeMinutes + member.stats.playtimeMinutes,
      achievementsUnlocked: acc.achievementsUnlocked + member.stats.achievementsUnlocked,
    }),
    { playtimeMinutes: 0, achievementsUnlocked: 0 },
  );

  return (
    <div className="mx-auto max-w-2xl space-y-4">
      <Link
        href="/circulo"
        className="inline-flex items-center gap-1.5 text-sm text-muted transition-colors hover:text-ink"
      >
        <ArrowLeftIcon className="h-4 w-4" />
        Mi circulo
      </Link>

      <header className="space-y-1">
        <h1 className="text-xl font-semibold tracking-tight text-ink-strong">{circle.name}</h1>
        <p className="numeric text-sm text-muted">
          {circle.memberCount} {circle.memberCount === 1 ? 'miembro' : 'miembros'}
        </p>
      </header>

      <Card>
        <CardHeader>
          <CardTitle>Ranking</CardTitle>
          <CardDescription>
            Varios marcadores a proposito: asi nadie gana solo por terminar juegos cortos.
          </CardDescription>
        </CardHeader>

        <CardContent className="space-y-4">
          <div className="flex flex-wrap gap-1">
            {RANKINGS.map((option) => (
              <Link
                key={option.key}
                href={`/circulo/${id}?ranking=${option.key}`}
                className={cn(
                  'rounded-full px-2.5 py-1 text-xs transition-colors',
                  metric === option.key
                    ? 'bg-accent/16 font-medium text-accent-dim'
                    : 'text-muted hover:bg-overlay hover:text-ink',
                )}
              >
                {option.label}
              </Link>
            ))}
          </div>

          <ol className="space-y-1.5">
            {rankings.entries.map((entry, index) => (
              <li
                key={entry.user.id}
                className="flex items-center gap-3 rounded-field border border-line px-3 py-2.5"
              >
                <span
                  className={cn(
                    'numeric grid h-6 w-6 shrink-0 place-items-center rounded-full text-xs font-semibold',
                    index === 0 ? 'bg-platinum/15 text-platinum' : 'bg-overlay text-muted',
                  )}
                >
                  {index + 1}
                </span>
                <Avatar src={entry.user.avatarUrl} name={entry.user.displayName} size={30} />
                <Link href={`/u/${entry.user.username}`} className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium text-ink">{entry.user.displayName}</p>
                  <p className="truncate text-xs text-muted">@{entry.user.username}</p>
                </Link>
                <span className="numeric shrink-0 text-sm font-semibold text-ink">
                  {formatMetric(metric, entry.value)}
                </span>
              </li>
            ))}
          </ol>
        </CardContent>
      </Card>

      <FunFactsCard
        title="Datos absurdos del circulo"
        stats={circleStats}
        seed={circle.id}
      />

      <Card>
        <CardHeader>
          <CardTitle>Miembros</CardTitle>
          {canInvite && <CardDescription>Anade a alguien por su username.</CardDescription>}
        </CardHeader>

        <CardContent className="space-y-4">
          {canInvite && <AddCircleMemberForm circleId={id} />}

          <div className="space-y-2">
            {circle.members.map((member) => (
              <div
                key={member.user.id}
                className="flex items-center gap-3 rounded-field border border-line px-3 py-2.5"
              >
                <Avatar src={member.user.avatarUrl} name={member.user.displayName} size={34} />
                <Link href={`/u/${member.user.username}`} className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium text-ink">{member.user.displayName}</p>
                  <div className="numeric flex flex-wrap items-center gap-x-3 text-xs text-muted">
                    <span className="inline-flex items-center gap-1">
                      <TrophyIcon className="h-3 w-3" />
                      {member.stats.completedGames}
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <MedalIcon className="h-3 w-3" />
                      {formatNumber(member.stats.achievementsUnlocked)}
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <ClockIcon className="h-3 w-3" />
                      {formatPlaytime(member.stats.playtimeMinutes)}
                    </span>
                  </div>
                </Link>
                {member.role !== 'MEMBER' && <Badge tone="outline">{member.role === 'OWNER' ? 'Dueno' : 'Admin'}</Badge>}
              </div>
            ))}
          </div>
        </CardContent>
      </Card>
    </div>
  );
}

function formatMetric(metric: RankingMetric, value: number): string {
  if (metric === 'playtimeMinutes') return formatPlaytime(value);
  if (metric === 'averageCompletion') return `${value}%`;
  return formatNumber(value);
}
