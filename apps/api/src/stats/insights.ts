import type {
  InsightsFilters,
  InsightsGame,
  InsightsPeriod,
  InsightsStatus,
  PlatformSlug,
  TrophyTier,
  UserInsights,
} from '@gc/types';

/**
 * Calculo de las estadisticas personales. Funciones puras: ni Prisma ni reloj,
 * que se reciben como datos.
 */

export interface InsightsUserGame {
  id: string;
  gameId: string;
  name: string;
  coverUrl: string | null;
  platform: { slug: PlatformSlug; name: string };
  playtimeMinutes: number;
  achievementsUnlocked: number;
  achievementsTotal: number;
  completionPercentage: number;
  completed: boolean;
  completedAt: Date | null;
}

export interface InsightsUnlock {
  gameId: string;
  platform: PlatformSlug;
  name: string;
  tier: TrophyTier | null;
  globalPercentage: number | null;
  unlockedAt: Date | null;
}

type Unit = UserInsights['activity']['timeline']['unit'];

const TOP_GAMES = 10;
const RAREST = 5;
/** Con menos años que estos, "todo" se ve mejor por meses. */
const MIN_YEARS_FOR_YEARLY = 3;

const gameKey = (game: { gameId: string; platform: PlatformSlug }) =>
  `${game.platform}:${game.gameId}`;

export function buildInsights(
  games: InsightsUserGame[],
  unlocks: InsightsUnlock[],
  filters: InsightsFilters,
  now: Date,
): UserInsights {
  const local = localClock(filters.timeZone);
  const today = local(now).day;
  const period = filters.period ?? 'all';

  const dated = unlocks.map((unlock) => ({
    ...unlock,
    at: unlock.unlockedAt ? local(unlock.unlockedAt) : null,
  }));

  const selected = games.filter(
    (game) =>
      (!filters.platform || game.platform.slug === filters.platform) &&
      (!filters.status || statusOf(game) === filters.status),
  );
  const gamesByKey = new Map(
    selected.map((game) => [gameKey({ gameId: game.gameId, platform: game.platform.slug }), game]),
  );

  const range = rangeOf(period, today);
  const inRange = (day: string | undefined) =>
    range === null || (day !== undefined && day >= range.from && day <= range.to);

  const mine = dated.flatMap((unlock) => {
    const game = gamesByKey.get(gameKey(unlock));
    return game && inRange(unlock.at?.day) ? [{ ...unlock, game }] : [];
  });
  const completions = selected.flatMap((game) => {
    if (!game.completed) return [];
    const day = game.completedAt ? local(game.completedAt).day : undefined;
    return inRange(day) ? [{ day }] : [];
  });

  const perDay = countBy(mine.flatMap((unlock) => unlock.at?.day ?? []));
  const days = [...perDay.keys()].sort();
  const perGame = countBy(mine.map((unlock) => unlock.game));
  const tiers = mine.flatMap((unlock) => unlock.tier ?? []);

  const byWeekday = new Array<number>(7).fill(0);
  const byHour = new Array<number>(24).fill(0);
  for (const { at } of mine) {
    if (!at) continue;
    byWeekday[weekdayOf(at.day)] += 1;
    byHour[at.hour] += 1;
  }

  return {
    available: {
      years: [...new Set(dated.flatMap((unlock) => (unlock.at ? yearOf(unlock.at.day) : [])))].sort(
        (a, b) => b - a,
      ),
      platforms: [...new Map(games.map((game) => [game.platform.slug, game.platform])).values()].sort(
        (a, b) => a.name.localeCompare(b.name),
      ),
    },
    activity: {
      achievements: mine.length,
      completedGames: completions.length,
      games: perGame.size,
      activeDays: days.length,
      longestStreak: longestStreak(days),
      bestDay: days.reduce<{ date: string; achievements: number } | null>((best, date) => {
        const achievements = perDay.get(date) ?? 0;
        return achievements > (best?.achievements ?? 0) ? { date, achievements } : best;
      }, null),
      timeline: timelineOf(period, range, today, days, perDay, countBy(completions.flatMap(({ day }) => day ?? []))),
      byWeekday,
      byHour,
      topGames: topOf([...perGame].map(([game, value]) => toInsightsGame(game, value))),
      trophies:
        tiers.length === 0
          ? null
          : {
              BRONZE: tiers.filter((tier) => tier === 'BRONZE').length,
              SILVER: tiers.filter((tier) => tier === 'SILVER').length,
              GOLD: tiers.filter((tier) => tier === 'GOLD').length,
              PLATINUM: tiers.filter((tier) => tier === 'PLATINUM').length,
            },
      rarest: mine
        .flatMap(({ name, globalPercentage, game }) =>
          globalPercentage === null
            ? []
            : [{ userGameId: game.id, name, gameName: game.name, globalPercentage }],
        )
        .sort((a, b) => a.globalPercentage - b.globalPercentage)
        .slice(0, RAREST),
    },
    library: range === null ? libraryOf(selected) : null,
  };
}

function libraryOf(games: InsightsUserGame[]): NonNullable<UserInsights['library']> {
  const progress = new Array<number>(6).fill(0);
  for (const game of games) {
    if (game.achievementsTotal > 0) progress[progressBucket(game)] += 1;
  }

  const byPlatform = new Map<PlatformSlug, NonNullable<UserInsights['library']>['byPlatform'][number]>();
  for (const game of games) {
    const row = byPlatform.get(game.platform.slug) ?? {
      platform: game.platform.slug,
      name: game.platform.name,
      games: 0,
      completedGames: 0,
      achievements: 0,
      playtimeMinutes: 0,
    };
    row.games += 1;
    row.completedGames += game.completed ? 1 : 0;
    row.achievements += game.achievementsUnlocked;
    row.playtimeMinutes += game.playtimeMinutes;
    byPlatform.set(game.platform.slug, row);
  }

  return {
    games: games.length,
    completedGames: games.filter((game) => game.completed).length,
    playtimeMinutes: games.reduce((sum, game) => sum + game.playtimeMinutes, 0),
    achievementsTotal: games.reduce((sum, game) => sum + game.achievementsTotal, 0),
    mostPlayed: topOf(games.map((game) => toInsightsGame(game, game.playtimeMinutes))),
    progress,
    byPlatform: [...byPlatform.values()].sort((a, b) => b.games - a.games),
  };
}

function statusOf(game: InsightsUserGame): InsightsStatus {
  if (game.completed) return 'completed';
  return game.playtimeMinutes > 0 || game.achievementsUnlocked > 0 ? 'in_progress' : 'not_started';
}

/** En PlayStation el platino completa el juego aunque falten trofeos de DLC. */
function progressBucket(game: InsightsUserGame): number {
  if (game.completed) return 5;
  if (game.achievementsUnlocked === 0) return 0;
  return 1 + Math.min(Math.floor(game.completionPercentage / 25), 3);
}

function toInsightsGame(game: InsightsUserGame, value: number): InsightsGame {
  return {
    userGameId: game.id,
    name: game.name,
    coverUrl: game.coverUrl,
    platform: game.platform.slug,
    value,
  };
}

function topOf(games: InsightsGame[]): InsightsGame[] {
  return games
    .filter((game) => game.value > 0)
    .sort((a, b) => b.value - a.value || a.name.localeCompare(b.name))
    .slice(0, TOP_GAMES);
}

function countBy<T>(values: T[]): Map<T, number> {
  const counts = new Map<T, number>();
  for (const value of values) counts.set(value, (counts.get(value) ?? 0) + 1);
  return counts;
}

// ---------------------------------------------------------------------------
// Fechas. Los dias son texto AAAA-MM-DD en la zona del usuario: se comparan y
// ordenan solos, y sumar dias no tropieza con los cambios de hora.
// ---------------------------------------------------------------------------

function localClock(timeZone = 'UTC') {
  const format = new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    hourCycle: 'h23',
  });

  return (date: Date): { day: string; hour: number } => {
    const parts = Object.fromEntries(
      format.formatToParts(date).map(({ type, value }) => [type, value]),
    );
    return { day: `${parts.year}-${parts.month}-${parts.day}`, hour: Number(parts.hour) };
  };
}

function rangeOf(period: InsightsPeriod, today: string): { from: string; to: string } | null {
  switch (period) {
    case 'all':
      return null;
    case '30d':
      return { from: addDays(today, -29), to: today };
    case '90d':
      // Trece semanas enteras, para que la primera barra no salga a medias.
      return { from: addDays(startOf('week', today), -12 * 7), to: today };
    case '12m':
      return { from: addMonths(startOf('month', today), -11), to: today };
    default:
      return { from: `${period}-01-01`, to: `${period}-12-31` };
  }
}

function timelineOf(
  period: InsightsPeriod,
  range: { from: string; to: string } | null,
  today: string,
  days: string[],
  achievements: Map<string, number>,
  completions: Map<string, number>,
): UserInsights['activity']['timeline'] {
  const first = range?.from ?? [...days, ...completions.keys()].sort()[0];
  const unit = unitFor(period, first, today);
  if (first === undefined) return { unit, points: [] };

  const last = range && range.to < today ? range.to : today;
  const points = new Map<string, { achievements: number; completedGames: number }>();
  for (let start = startOf(unit, first); start <= last; start = next(unit, start)) {
    points.set(start, { achievements: 0, completedGames: 0 });
  }

  for (const [day, count] of achievements) {
    const point = points.get(startOf(unit, day));
    if (point) point.achievements += count;
  }
  for (const [day, count] of completions) {
    const point = points.get(startOf(unit, day));
    if (point) point.completedGames += count;
  }

  return { unit, points: [...points].map(([start, point]) => ({ start, ...point })) };
}

function unitFor(period: InsightsPeriod, first: string | undefined, today: string): Unit {
  if (period === '30d') return 'day';
  if (period === '90d') return 'week';
  if (period !== 'all' || first === undefined) return 'month';
  return yearOf(today) - yearOf(first) + 1 >= MIN_YEARS_FOR_YEARLY ? 'year' : 'month';
}

function longestStreak(sortedDays: string[]): number {
  let longest = 0;
  let current = 0;
  let previous: string | null = null;
  for (const day of sortedDays) {
    current = previous !== null && addDays(previous, 1) === day ? current + 1 : 1;
    longest = Math.max(longest, current);
    previous = day;
  }
  return longest;
}

const yearOf = (day: string) => Number(day.slice(0, 4));

/** 0 es lunes. */
const weekdayOf = (day: string) => (new Date(day).getUTCDay() + 6) % 7;

function addDays(day: string, amount: number): string {
  const date = new Date(day);
  date.setUTCDate(date.getUTCDate() + amount);
  return date.toISOString().slice(0, 10);
}

function addMonths(firstOfMonth: string, amount: number): string {
  const date = new Date(firstOfMonth);
  date.setUTCMonth(date.getUTCMonth() + amount);
  return date.toISOString().slice(0, 10);
}

function startOf(unit: Unit, day: string): string {
  switch (unit) {
    case 'day':
      return day;
    case 'week':
      return addDays(day, -weekdayOf(day));
    case 'month':
      return `${day.slice(0, 7)}-01`;
    case 'year':
      return `${day.slice(0, 4)}-01-01`;
  }
}

function next(unit: Unit, start: string): string {
  switch (unit) {
    case 'day':
      return addDays(start, 1);
    case 'week':
      return addDays(start, 7);
    case 'month':
      return addMonths(start, 1);
    case 'year':
      return addMonths(start, 12);
  }
}
