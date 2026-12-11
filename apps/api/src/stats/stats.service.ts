import { Injectable, NotFoundException } from '@nestjs/common';
import type {
  ComparisonResult,
  GameSummary,
  InsightsFilters,
  PlatformSlug,
  RankingMetric,
  UserInsights,
} from '@gc/types';
import { PrismaService } from '../prisma/prisma.service';
import { publicUserSelect, toPublicUser } from '../social/friends.service';
import { buildInsights } from './insights';

/** Cifras resumidas de un perfil, tal y como aparecen en listas y rankings. */
export interface CompactStats {
  completedGames: number;
  platinumGames: number;
  achievementsUnlocked: number;
  playtimeMinutes: number;
  averageCompletion: number;
  completedGoals: number;
}

@Injectable()
export class StatsService {
  constructor(private readonly prisma: PrismaService) {}

  async compactFor(userId: string): Promise<CompactStats> {
    const [completedGames, platinumGames, achievements, aggregate, completedGoals] =
      await Promise.all([
        this.prisma.userGame.count({ where: { userId, completed: true } }),
        this.prisma.userGame.count({
          where: {
            userId,
            completed: true,
            completionType: { in: ['PLATINUM', 'PLATFORM_100_PERCENT'] },
          },
        }),
        this.prisma.userAchievement.count({ where: { userId, unlocked: true } }),
        this.prisma.userGame.aggregate({
          where: { userId },
          _sum: { playtimeMinutes: true },
          _avg: { completionPercentage: true },
        }),
        this.prisma.goal.count({ where: { userId, status: 'COMPLETED' } }),
      ]);

    return {
      completedGames,
      platinumGames,
      achievementsUnlocked: achievements,
      playtimeMinutes: aggregate._sum.playtimeMinutes ?? 0,
      averageCompletion: Math.round((aggregate._avg.completionPercentage ?? 0) * 10) / 10,
      completedGoals,
    };
  }

  /** Estadisticas personales con filtros. Las cuentas estan en `insights.ts`. */
  async insightsFor(userId: string, filters: InsightsFilters): Promise<UserInsights> {
    const [games, unlocks] = await Promise.all([
      this.prisma.userGame.findMany({
        where: { userId },
        select: {
          id: true,
          gameId: true,
          playtimeMinutes: true,
          achievementsUnlocked: true,
          achievementsTotal: true,
          completionPercentage: true,
          completed: true,
          completedAt: true,
          game: { select: { name: true, coverUrl: true } },
          platform: { select: { slug: true, name: true } },
        },
      }),
      this.prisma.userAchievement.findMany({
        where: { userId, unlocked: true },
        select: {
          unlockedAt: true,
          achievement: {
            select: {
              name: true,
              tier: true,
              globalPercentage: true,
              gamePlatform: { select: { gameId: true, platform: { select: { slug: true } } } },
            },
          },
        },
      }),
    ]);

    return buildInsights(
      games.map(({ game, platform, ...row }) => ({
        ...row,
        ...game,
        platform: { slug: platform.slug as PlatformSlug, name: platform.name },
      })),
      unlocks.map(({ unlockedAt, achievement: { gamePlatform, ...achievement } }) => ({
        ...achievement,
        unlockedAt,
        gameId: gamePlatform.gameId,
        platform: gamePlatform.platform.slug as PlatformSlug,
      })),
      filters,
      new Date(),
    );
  }

  async metricFor(userId: string, metric: RankingMetric): Promise<number> {
    const stats = await this.compactFor(userId);

    switch (metric) {
      case 'platinumGames':
        return stats.platinumGames;
      case 'achievementsUnlocked':
        return stats.achievementsUnlocked;
      case 'playtimeMinutes':
        return stats.playtimeMinutes;
      case 'completedGoals':
        return stats.completedGoals;
      case 'averageCompletion':
        return stats.averageCompletion;
      default:
        return stats.completedGames;
    }
  }

  /**
   * Comparacion entre dos perfiles (seccion 16). Incluye juegos compartidos y
   * los que uno completo y el otro no, que es lo que de verdad pica.
   */
  async compare(userId: string, otherUsername: string): Promise<ComparisonResult> {
    const [me, other] = await Promise.all([
      this.prisma.user.findUnique({ where: { id: userId }, select: publicUserSelect }),
      this.prisma.user.findUnique({
        where: { username: otherUsername.toLowerCase() },
        select: publicUserSelect,
      }),
    ]);

    if (!me) throw new NotFoundException('Usuario no encontrado');
    if (!other) throw new NotFoundException('No existe nadie con ese username');

    const [myStats, otherStats, myGames, otherGames] = await Promise.all([
      this.compactFor(me.id),
      this.compactFor(other.id),
      this.gamesOf(me.id),
      this.gamesOf(other.id),
    ]);

    const otherByKey = new Map(otherGames.map((row) => [`${row.gameId}:${row.platformSlug}`, row]));

    const sharedGames: ComparisonResult['sharedGames'] = [];
    for (const mine of myGames) {
      const theirs = otherByKey.get(`${mine.gameId}:${mine.platformSlug}`);
      if (!theirs) continue;

      sharedGames.push({
        game: mine.game,
        platform: mine.platformSlug as ComparisonResult['sharedGames'][number]['platform'],
        user: {
          completed: mine.completed,
          completionPercentage: mine.completionPercentage,
          playtimeMinutes: mine.playtimeMinutes,
        },
        friend: {
          completed: theirs.completed,
          completionPercentage: theirs.completionPercentage,
          playtimeMinutes: theirs.playtimeMinutes,
        },
      });
    }

    sharedGames.sort((a, b) => b.user.playtimeMinutes - a.user.playtimeMinutes);

    const otherCompletedGameIds = new Set(
      otherGames.filter((row) => row.completed).map((row) => row.gameId),
    );
    const myCompletedGameIds = new Set(
      myGames.filter((row) => row.completed).map((row) => row.gameId),
    );

    return {
      user: toPublicUser(me),
      friend: toPublicUser(other),
      totals: {
        completedGames: { user: myStats.completedGames, friend: otherStats.completedGames },
        platinumGames: { user: myStats.platinumGames, friend: otherStats.platinumGames },
        achievementsUnlocked: {
          user: myStats.achievementsUnlocked,
          friend: otherStats.achievementsUnlocked,
        },
        playtimeMinutes: { user: myStats.playtimeMinutes, friend: otherStats.playtimeMinutes },
        averageCompletion: {
          user: myStats.averageCompletion,
          friend: otherStats.averageCompletion,
        },
      },
      sharedGames: sharedGames.slice(0, 50),
      onlyUserCompleted: dedupeGames(
        myGames.filter((row) => row.completed && !otherCompletedGameIds.has(row.gameId)),
      ).slice(0, 30),
      onlyFriendCompleted: dedupeGames(
        otherGames.filter((row) => row.completed && !myCompletedGameIds.has(row.gameId)),
      ).slice(0, 30),
    };
  }

  private async gamesOf(userId: string) {
    const rows = await this.prisma.userGame.findMany({
      where: { userId },
      select: {
        gameId: true,
        completed: true,
        completionPercentage: true,
        playtimeMinutes: true,
        game: { select: { id: true, slug: true, name: true, coverUrl: true } },
        platform: { select: { slug: true } },
      },
    });

    return rows.map((row) => ({
      gameId: row.gameId,
      game: row.game,
      platformSlug: row.platform.slug,
      completed: row.completed,
      completionPercentage: row.completionPercentage,
      playtimeMinutes: row.playtimeMinutes,
    }));
  }
}

/** Un mismo juego puede estar en varias plataformas: en la lista va una vez. */
function dedupeGames(rows: Array<{ gameId: string; game: GameSummary }>): GameSummary[] {
  const seen = new Set<string>();
  const games: GameSummary[] = [];

  for (const row of rows) {
    if (seen.has(row.gameId)) continue;
    seen.add(row.gameId);
    games.push(row.game);
  }

  return games;
}
