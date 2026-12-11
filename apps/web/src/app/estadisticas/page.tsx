import { cookies } from 'next/headers';
import Link from 'next/link';
import type {
  InsightsFilters,
  InsightsGame,
  InsightsPeriod,
  InsightsStatus,
  PlatformSlug,
  TrophyTier,
  UserInsights,
} from '@gc/types';
import { ColumnChart, type Column } from '@/components/column-chart';
import { CoverImage } from '@/components/cover-image';
import { FilterGroup } from '@/components/filter-group';
import { PLATFORM_ICONS } from '@/components/icons';
import { TimeZoneSync } from '@/components/time-zone-sync';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { api } from '@/lib/api';
import { TROPHY_TIER_LABELS } from '@/lib/completion';
import { requireUser } from '@/lib/session';
import { formatNumber, formatPlaytime } from '@/lib/utils';

export const metadata = { title: 'Mis estadisticas' };

const PATH = '/estadisticas';

const PERIODS = [
  { key: '', label: 'Todo' },
  { key: '30d', label: '30 dias' },
  { key: '90d', label: '3 meses' },
  { key: '12m', label: '12 meses' },
];

const STATUSES: Record<string, { label: string; value: InsightsStatus }> = {
  completados: { label: 'Completados', value: 'completed' },
  pendientes: { label: 'En curso', value: 'in_progress' },
  'sin-empezar': { label: 'Sin empezar', value: 'not_started' },
};

const WEEKDAYS = ['Lunes', 'Martes', 'Miercoles', 'Jueves', 'Viernes', 'Sabado', 'Domingo'];
const PROGRESS = ['0%', '1-24%', '25-49%', '50-74%', '75-99%', 'Completados'];
const PROGRESS_SHORT = ['0', '1+', '25+', '50+', '75+', '100'];
const TIERS: TrophyTier[] = ['PLATINUM', 'GOLD', 'SILVER', 'BRONZE'];

interface PageProps {
  searchParams: Promise<{ periodo?: string; plataforma?: string; estado?: string }>;
}

export default async function InsightsPage({ searchParams }: PageProps) {
  const { accessToken } = await requireUser();
  const params = await searchParams;
  const timeZone = (await cookies()).get('tz')?.value;
  const filters = readFilters(params, timeZone);

  const { activity, library, available } = await api.insights(accessToken, filters);
  const isEmpty = activity.achievements === 0 && activity.completedGames === 0 && !library?.games;

  return (
    <div className="space-y-6">
      <TimeZoneSync current={timeZone} />

      <header className="space-y-1">
        <h1 className="text-xl font-semibold tracking-tight text-ink-strong">Mis estadisticas</h1>
        <p className="text-sm text-muted">Esta pagina solo la ves tu.</p>
      </header>

      {available.platforms.length === 0 ? (
        <NoGames />
      ) : (
        <>
          <div className="flex flex-wrap items-center gap-x-6 gap-y-3 border-b border-line pb-4">
            <FilterGroup
              path={PATH}
              label="Periodo"
              options={PERIODS}
              active={filters.period ?? ''}
              param="periodo"
              params={params}
            />
            {available.years.length > 0 && (
              <FilterGroup
                path={PATH}
                label="Año"
                options={available.years.map((year) => ({ key: String(year), label: String(year) }))}
                active={filters.period ?? ''}
                param="periodo"
                params={params}
              />
            )}
            {available.platforms.length > 1 && (
              <FilterGroup
                path={PATH}
                label="Plataforma"
                options={[
                  { key: '', label: 'Todas' },
                  ...available.platforms.map(({ slug, name }) => ({ key: slug, label: name })),
                ]}
                active={filters.platform ?? ''}
                param="plataforma"
                params={params}
              />
            )}
            <FilterGroup
              path={PATH}
              label="Estado"
              options={[
                { key: '', label: 'Todos' },
                ...Object.entries(STATUSES).map(([key, { label }]) => ({ key, label })),
              ]}
              active={filters.status ? (params.estado ?? '') : ''}
              param="estado"
              params={params}
            />
          </div>

          {isEmpty ? (
            <NoMatches />
          ) : (
            <>
              <Summary activity={activity} library={library} />

              {activity.achievements > 0 && <Activity activity={activity} />}

              {library ? (
                <Library library={library} showPlatforms={!filters.platform} />
              ) : (
                <p className="text-sm leading-relaxed text-muted">
                  Las horas jugadas y el avance de tus juegos salen con el periodo{' '}
                  <span className="text-soft">Todo</span>: las plataformas solo dan el total de
                  horas de cada juego, no cuando lo jugaste.
                </p>
              )}
            </>
          )}
        </>
      )}
    </div>
  );
}

/** Lo que venga mal escrito en la URL se ignora, como si no hubiera filtro. */
function readFilters(
  params: Awaited<PageProps['searchParams']>,
  timeZone: string | undefined,
): InsightsFilters {
  const { periodo = '', plataforma = '', estado = '' } = params;

  return {
    period: /^(30d|90d|12m|20\d{2})$/.test(periodo) ? (periodo as InsightsPeriod) : undefined,
    platform: Object.hasOwn(PLATFORM_ICONS, plataforma) ? (plataforma as PlatformSlug) : undefined,
    status: Object.hasOwn(STATUSES, estado) ? STATUSES[estado].value : undefined,
    timeZone: isTimeZone(timeZone) ? timeZone : undefined,
  };
}

// ---------------------------------------------------------------------------
// Secciones
// ---------------------------------------------------------------------------

function Summary({ activity, library }: Pick<UserInsights, 'activity' | 'library'>) {
  const { bestDay } = activity;

  return (
    <section className="grid grid-cols-2 gap-4 lg:grid-cols-3">
      {library ? (
        <>
          <Stat
            label="Horas jugadas"
            value={formatPlaytime(library.playtimeMinutes)}
            hint={`en ${plural(library.games, 'juego', 'juegos')}`}
          />
          <Stat
            label="Completados"
            value={formatNumber(library.completedGames)}
            hint={`${percent(library.completedGames, library.games)} de los juegos`}
          />
        </>
      ) : (
        <>
          <Stat
            label="Juegos con logros"
            value={formatNumber(activity.games)}
            hint="en los que sacaste alguno"
          />
          <Stat
            label="Completados"
            value={formatNumber(activity.completedGames)}
            hint="en este periodo"
          />
        </>
      )}
      <Stat
        label="Logros"
        value={formatNumber(activity.achievements)}
        hint={
          library
            ? `${percent(activity.achievements, library.achievementsTotal)} de los posibles`
            : 'en este periodo'
        }
      />
      <Stat
        label="Dias con logros"
        value={formatNumber(activity.activeDays)}
        hint={`${average(activity.achievements, activity.activeDays)} logros de media cada uno`}
      />
      <Stat
        label="Mejor racha"
        value={plural(activity.longestStreak, 'dia', 'dias')}
        hint="seguidos sacando logros"
      />
      <Stat
        label="Mejor dia"
        value={bestDay ? plural(bestDay.achievements, 'logro', 'logros') : 'Ninguno'}
        hint={
          bestDay
            ? formatDay(bestDay.date, { day: 'numeric', month: 'long', year: 'numeric' })
            : 'sin logros todavia'
        }
      />
    </section>
  );
}

function Activity({ activity }: { activity: UserInsights['activity'] }) {
  const { timeline, byWeekday, byHour, topGames, trophies, rarest } = activity;

  return (
    <>
      {timeline.points.length > 0 && (
        <ChartCard title={TIMELINE_TITLES[timeline.unit]}>
          <ColumnChart
            title={TIMELINE_TITLES[timeline.unit]}
            unit="logros"
            columns={timelineColumns(timeline)}
            height={220}
          />
        </ChartCard>
      )}

      <div className="grid gap-4 lg:grid-cols-2">
        <ChartCard title="Que dia de la semana sacas logros">
          <ColumnChart
            title="Logros por dia de la semana"
            unit="logros"
            columns={WEEKDAYS.map((label, index) => ({
              label,
              tick: label.slice(0, 3),
              value: byWeekday[index],
            }))}
          />
        </ChartCard>
        <ChartCard title="A que hora los sacas">
          <ColumnChart
            title="Logros por hora del dia"
            unit="logros"
            columns={byHour.map((value, hour) => ({
              label: `De ${hour}:00 a ${hour}:59`,
              tick: hour % 6 === 0 ? `${hour}:00` : '',
              value,
            }))}
          />
        </ChartCard>
      </div>

      <div className="grid items-start gap-4 lg:grid-cols-2">
        <RankedGames
          title="Juegos con mas logros"
          games={topGames}
          format={(value) => plural(value, 'logro', 'logros')}
        />
        {trophies && <Trophies trophies={trophies} rarest={rarest} />}
      </div>
    </>
  );
}

function Trophies({
  trophies,
  rarest,
}: {
  trophies: Record<TrophyTier, number>;
  rarest: UserInsights['activity']['rarest'];
}) {
  return (
    <ChartCard title="Trofeos de PlayStation">
      <dl className="grid grid-cols-4 gap-2">
        {TIERS.map((tier) => (
          <div key={tier} className="flex flex-col-reverse">
            <dt className="text-xs text-muted">{TROPHY_TIER_LABELS[tier]}</dt>
            <dd className="text-xl font-semibold text-ink-strong">{formatNumber(trophies[tier])}</dd>
          </div>
        ))}
      </dl>

      {rarest.length > 0 && (
        <div className="mt-6 space-y-1">
          <h3 className="text-sm font-medium text-soft">Los mas raros que tienes</h3>
          <ul className="divide-y divide-line">
            {rarest.map((trophy) => (
              <li key={`${trophy.userGameId}:${trophy.name}`}>
                <Link
                  href={`/juegos/${trophy.userGameId}`}
                  className="group flex items-center justify-between gap-3 py-2"
                >
                  <span className="min-w-0">
                    <span className="block truncate text-sm text-ink group-hover:text-ink-strong">
                      {trophy.name}
                    </span>
                    <span className="block truncate text-xs text-muted">{trophy.gameName}</span>
                  </span>
                  <span className="numeric shrink-0 text-xs text-soft">
                    lo tiene el {trophy.globalPercentage.toLocaleString('es')}%
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </div>
      )}
    </ChartCard>
  );
}

function Library({
  library,
  showPlatforms,
}: {
  library: NonNullable<UserInsights['library']>;
  showPlatforms: boolean;
}) {
  const withAchievements = library.progress.reduce((sum, count) => sum + count, 0);

  return (
    <>
      <div className="grid items-start gap-4 lg:grid-cols-2">
        {library.mostPlayed.length > 0 && (
          <RankedGames title="Juegos con mas horas" games={library.mostPlayed} format={formatPlaytime} />
        )}

        {withAchievements > 0 && (
          <ChartCard
            title="Avance de tus juegos"
            description={`Cuantos logros llevas en los ${formatNumber(withAchievements)} juegos que los tienen.`}
          >
            <ColumnChart
              title="Juegos segun su avance"
              unit="juegos"
              columns={PROGRESS.map((label, index) => ({
                label,
                tick: index === PROGRESS.length - 1 ? '100%' : label,
                shortTick: PROGRESS_SHORT[index],
                value: library.progress[index],
              }))}
            />
          </ChartCard>
        )}
      </div>

      {showPlatforms && library.byPlatform.length > 1 && (
        <ChartCard title="Por plataforma">
          <div className="overflow-x-auto">
            <table className="numeric w-full text-xs sm:text-sm">
              <thead className="text-[0.6875rem] text-muted sm:text-xs">
                <tr>
                  <th scope="col" className="pb-2 text-left font-normal">
                    Plataforma
                  </th>
                  {['Juegos', 'Completados', 'Logros', 'Horas'].map((heading) => (
                    <th key={heading} scope="col" className="pb-2 pl-2 text-right font-normal sm:pl-4">
                      {heading}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {library.byPlatform.map((row) => (
                  <tr key={row.platform} className="border-t border-line text-ink">
                    <th scope="row" className="py-2.5 text-left font-medium">
                      {row.name}
                    </th>
                    <td className="pl-2 text-right sm:pl-4">{formatNumber(row.games)}</td>
                    <td className="pl-2 text-right sm:pl-4">{formatNumber(row.completedGames)}</td>
                    <td className="pl-2 text-right sm:pl-4">{formatNumber(row.achievements)}</td>
                    <td className="whitespace-nowrap pl-2 text-right sm:pl-4">
                      {formatPlaytime(row.playtimeMinutes)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </ChartCard>
      )}
    </>
  );
}

// ---------------------------------------------------------------------------
// Piezas
// ---------------------------------------------------------------------------

function ChartCard({
  title,
  description,
  children,
}: {
  title: string;
  description?: string;
  children: React.ReactNode;
}) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>{title}</CardTitle>
        {description && <CardDescription>{description}</CardDescription>}
      </CardHeader>
      <CardContent>{children}</CardContent>
    </Card>
  );
}

function RankedGames({
  title,
  games,
  format,
}: {
  title: string;
  games: InsightsGame[];
  format: (value: number) => string;
}) {
  const highest = games[0]?.value ?? 1;

  return (
    <ChartCard title={title}>
      <ol className="space-y-3">
        {games.map((game) => {
          const PlatformIcon = PLATFORM_ICONS[game.platform as keyof typeof PLATFORM_ICONS];

          return (
            <li key={game.userGameId}>
              <Link href={`/juegos/${game.userGameId}`} className="group flex items-center gap-3">
                <CoverImage
                  src={game.coverUrl}
                  className="h-8 w-[68px] shrink-0 rounded object-cover"
                  fallback={
                    <span className="grid h-8 w-[68px] shrink-0 place-items-center rounded bg-overlay text-muted/60">
                      {PlatformIcon && <PlatformIcon className="h-4 w-4" />}
                    </span>
                  }
                />
                <span className="min-w-0 flex-1 space-y-1.5">
                  <span className="flex items-baseline justify-between gap-3">
                    <span className="truncate text-sm text-ink group-hover:text-ink-strong">
                      {game.name}
                    </span>
                    <span className="numeric flex shrink-0 items-center gap-1.5 text-xs text-soft">
                      {format(game.value)}
                      {PlatformIcon && <PlatformIcon className="h-3.5 w-3.5 text-muted" />}
                    </span>
                  </span>
                  <span
                    aria-hidden
                    className="block h-1.5 rounded-r-[4px] bg-accent transition-colors group-hover:bg-accent-hover"
                    style={{ width: `${Math.max((game.value / highest) * 100, 1)}%` }}
                  />
                </span>
              </Link>
            </li>
          );
        })}
      </ol>
    </ChartCard>
  );
}

function Stat({ label, value, hint }: { label: string; value: string; hint: string }) {
  return (
    <Card>
      <CardContent className="space-y-0.5 p-5 pt-5">
        <p className="truncate text-2xl font-semibold leading-tight tracking-tight text-ink-strong">
          {value}
        </p>
        <p className="pt-1.5 text-sm font-medium text-soft">{label}</p>
        <p className="text-xs text-muted">{hint}</p>
      </CardContent>
    </Card>
  );
}

function NoGames() {
  return (
    <Card>
      <CardContent className="space-y-4 px-6 py-14 text-center">
        <p className="mx-auto max-w-sm text-sm leading-relaxed text-muted">
          Todavia no tienes juegos. Vincula Steam o PlayStation y aqui saldran tus estadisticas.
        </p>
        <Link href="/settings/integrations" className="inline-block">
          <Button size="sm">Vincular una cuenta</Button>
        </Link>
      </CardContent>
    </Card>
  );
}

function NoMatches() {
  return (
    <Card>
      <CardContent className="space-y-4 px-6 py-14 text-center">
        <p className="text-sm text-muted">No hay nada que contar con esos filtros.</p>
        <Link href={PATH} className="inline-block">
          <Button variant="outline" size="sm">
            Quitar filtros
          </Button>
        </Link>
      </CardContent>
    </Card>
  );
}

// ---------------------------------------------------------------------------
// Textos
// ---------------------------------------------------------------------------

const TIMELINE_TITLES = {
  day: 'Logros por dia',
  week: 'Logros por semana',
  month: 'Logros por mes',
  year: 'Logros por año',
};

/** Etiquetas que caben en el eje sin pisarse, tambien en el movil. */
const MAX_TICKS = { day: 6, week: 5, month: 12, year: 12 };

function timelineColumns({ unit, points }: UserInsights['activity']['timeline']): Column[] {
  const every = Math.ceil(points.length / MAX_TICKS[unit]);

  return points.map(({ start, achievements, completedGames }, index) => ({
    tick: index % every === 0 ? TICKS[unit](start) : '',
    shortTick: index % every === 0 ? SHORT_TICKS[unit]?.(start) : '',
    label: LABELS[unit](start),
    value: achievements,
    note:
      completedGames > 0
        ? plural(completedGames, 'juego completado', 'juegos completados')
        : undefined,
  }));
}

const shortDay = (day: string) => formatDay(day, { day: 'numeric', month: 'short' });

const TICKS = {
  day: shortDay,
  week: shortDay,
  month: (day: string) => formatDay(day, { month: 'short' }),
  year: (day: string) => day.slice(0, 4),
};

/** Solo donde hay tantas barras que en el movil el texto normal no cabe. */
const SHORT_TICKS: Partial<typeof TICKS> = {
  month: (day) => formatDay(day, { month: 'narrow' }),
  year: (day) => day.slice(2, 4),
};

const LABELS = {
  day: (day: string) => formatDay(day, { weekday: 'long', day: 'numeric', month: 'long' }),
  week: (day: string) => `Semana del ${formatDay(day, { day: 'numeric', month: 'long' })}`,
  month: (day: string) => formatDay(day, { month: 'long', year: 'numeric' }),
  year: (day: string) => day.slice(0, 4),
};

/** El dia ya viene en la zona del usuario: se lee como UTC para no moverlo. */
function formatDay(day: string, options: Intl.DateTimeFormatOptions): string {
  return new Date(day).toLocaleDateString('es', { ...options, timeZone: 'UTC' });
}

function plural(count: number, one: string, many: string): string {
  return `${formatNumber(count)} ${count === 1 ? one : many}`;
}

function percent(part: number, total: number): string {
  return total === 0 ? '0%' : `${Math.round((part / total) * 100)}%`;
}

function average(total: number, count: number): string {
  return (count === 0 ? 0 : total / count).toLocaleString('es', { maximumFractionDigits: 1 });
}

function isTimeZone(value: string | undefined): boolean {
  if (!value) return false;
  try {
    new Intl.DateTimeFormat('es', { timeZone: value });
    return true;
  } catch {
    return false;
  }
}
