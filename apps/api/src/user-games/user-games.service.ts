import { BadRequestException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { ActivityType, Prisma } from '@gc/database';
import type {
  Paginated,
  UserGameDetail,
  UserGameSummary,
  UserStats,
} from '@gc/types';
import { PrismaService } from '../prisma/prisma.service';
import { violatesUniqueField } from '../prisma/prisma-errors';
import { GamesService } from '../games/games.service';
import { GoalsService } from '../goals/goals.service';
import { completionTypeFor } from './completion';
import type { CreateUserGameDto } from './dto/create-user-game.dto';
import type { ListUserGamesDto } from './dto/list-user-games.dto';
import type { UpdateUserGameDto } from './dto/update-user-game.dto';

const summarySelect = {
  id: true,
  playtimeMinutes: true,
  achievementsUnlocked: true,
  achievementsTotal: true,
  completionPercentage: true,
  completed: true,
  completedAt: true,
  completionType: true,
  completionCriteria: true,
  notes: true,
  source: true,
  updatedAt: true,
  game: { select: { id: true, slug: true, name: true, coverUrl: true } },
  platform: { select: { slug: true, name: true } },
  goals: {
    where: { status: { not: 'ABANDONED' as const } },
    orderBy: { createdAt: 'desc' as const },
    take: 1,
    select: {
      id: true,
      status: true,
      targetDate: true,
      notes: true,
      createdAt: true,
      completedAt: true,
      _count: { select: { steps: true } },
    },
  },
} satisfies Prisma.UserGameSelect;

type SummaryRow = Prisma.UserGameGetPayload<{ select: typeof summarySelect }>;

@Injectable()
export class UserGamesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly games: GamesService,
    private readonly goals: GoalsService,
  ) {}

  // -------------------------------------------------------------------------
  // Lectura
  // -------------------------------------------------------------------------

  async listForUser(userId: string, filters: ListUserGamesDto): Promise<Paginated<UserGameSummary>> {
    const where: Prisma.UserGameWhereInput = { userId };

    if (filters.completed !== undefined) {
      where.completed = filters.completed;
    }
    if (filters.platform) {
      where.platform = { slug: filters.platform };
    }
    if (filters.q?.trim()) {
      where.game = { name: { contains: filters.q.trim(), mode: 'insensitive' } };
    }
    // "Mas avanzados" busca hacia donde seguir jugando: un juego ya al 100%
    // no tiene sentido ahi, aunque el filtro de Estado lo deje pasar.
    if (filters.sort === 'completion') {
      where.completionPercentage = { lt: 100 };
    }

    const limit = Math.min(filters.limit ?? 24, 100);
    const page = Math.max(filters.page ?? 1, 1);

    const [rows, total] = await Promise.all([
      this.prisma.userGame.findMany({
        where,
        select: summarySelect,
        orderBy: this.orderFor(filters.sort),
        take: limit,
        skip: (page - 1) * limit,
      }),
      this.prisma.userGame.count({ where }),
    ]);

    return {
      items: rows.map(toSummary),
      total,
      page,
      pageSize: limit,
    };
  }

  async findDetail(userGameId: string, viewerId: string | null): Promise<UserGameDetail> {
    const userGame = await this.prisma.userGame.findUnique({
      where: { id: userGameId },
      select: { ...summarySelect, userId: true, gameId: true, platformId: true },
    });

    if (!userGame) {
      throw new NotFoundException('Ese juego no esta en ningun perfil');
    }

    // Los perfiles son publicos, asi que cualquiera puede ver el detalle.
    // El viewerId se conserva para cuando existan perfiles privados.
    void viewerId;

    const gamePlatform = await this.prisma.gamePlatform.findUnique({
      where: {
        gameId_platformId: { gameId: userGame.gameId, platformId: userGame.platformId },
      },
      select: { id: true },
    });

    const achievements = gamePlatform
      ? await this.prisma.achievement.findMany({
          where: { gamePlatformId: gamePlatform.id },
          orderBy: { name: 'asc' },
          select: {
            id: true,
            name: true,
            description: true,
            iconUrl: true,
            tier: true,
            globalPercentage: true,
            userAchievements: {
              where: { userId: userGame.userId },
              select: { unlocked: true, unlockedAt: true },
              take: 1,
            },
          },
        })
      : [];

    return {
      ...toSummary(userGame),
      achievements: achievements.map((achievement) => ({
        id: achievement.id,
        name: achievement.name,
        description: achievement.description,
        iconUrl: achievement.iconUrl,
        tier: achievement.tier,
        globalPercentage: achievement.globalPercentage,
        unlocked: achievement.userAchievements[0]?.unlocked ?? false,
        unlockedAt: achievement.userAchievements[0]?.unlockedAt?.toISOString() ?? null,
      })),
    };
  }

  /** El detalle de un juego es publico, pero el chat solo debe asomarse a lo tuyo. */
  async belongsToUser(userGameId: string, userId: string): Promise<boolean> {
    const row = await this.prisma.userGame.findUnique({
      where: { id: userGameId },
      select: { userId: true },
    });
    return row?.userId === userId;
  }

  async statsFor(userId: string): Promise<UserStats> {
    const [aggregate, completedGames, platinumGames, unlocked, goals, byPlatformRows] =
      await Promise.all([
        this.prisma.userGame.aggregate({
          where: { userId },
          _count: { _all: true },
          _sum: { playtimeMinutes: true, achievementsUnlocked: true, achievementsTotal: true },
          _avg: { completionPercentage: true },
        }),
        this.prisma.userGame.count({ where: { userId, completed: true } }),
        this.prisma.userGame.count({
          where: { userId, completed: true, completionType: { in: ['PLATINUM', 'PLATFORM_100_PERCENT'] } },
        }),
        this.prisma.userAchievement.count({ where: { userId, unlocked: true } }),
        this.prisma.goal.groupBy({ by: ['status'], where: { userId }, _count: { _all: true } }),
        this.prisma.userGame.groupBy({
          by: ['platformId'],
          where: { userId },
          _count: { _all: true },
          _sum: { playtimeMinutes: true },
        }),
      ]);

    const completedByPlatform = await this.prisma.userGame.groupBy({
      by: ['platformId'],
      where: { userId, completed: true },
      _count: { _all: true },
    });
    const completedMap = new Map(
      completedByPlatform.map((row) => [row.platformId, row._count._all]),
    );

    const platforms = await this.prisma.platform.findMany({
      where: { id: { in: byPlatformRows.map((row) => row.platformId) } },
      select: { id: true, slug: true, name: true },
    });
    const platformMap = new Map(platforms.map((platform) => [platform.id, platform]));

    const activeGoals = goals
      .filter((row) => ['PLANNED', 'IN_PROGRESS', 'PAUSED'].includes(row.status))
      .reduce((sum, row) => sum + row._count._all, 0);
    const completedGoals =
      goals.find((row) => row.status === 'COMPLETED')?._count._all ?? 0;

    return {
      totalGames: aggregate._count._all,
      completedGames,
      platinumGames,
      achievementsUnlocked: unlocked,
      achievementsTotal: aggregate._sum.achievementsTotal ?? 0,
      playtimeMinutes: aggregate._sum.playtimeMinutes ?? 0,
      averageCompletion: Math.round((aggregate._avg.completionPercentage ?? 0) * 10) / 10,
      activeGoals,
      completedGoals,
      byPlatform: byPlatformRows
        .map((row) => {
          const platform = platformMap.get(row.platformId);
          return {
            platform: (platform?.slug ?? 'other') as UserStats['byPlatform'][number]['platform'],
            name: platform?.name ?? 'Otra',
            games: row._count._all,
            completed: completedMap.get(row.platformId) ?? 0,
            playtimeMinutes: row._sum.playtimeMinutes ?? 0,
          };
        })
        .sort((a, b) => b.games - a.games),
    };
  }

  // -------------------------------------------------------------------------
  // Escritura
  // -------------------------------------------------------------------------

  async create(userId: string, dto: CreateUserGameDto): Promise<UserGameSummary> {
    const platform = await this.prisma.platform.findUnique({
      where: { slug: dto.platformSlug },
      select: { id: true, slug: true },
    });

    if (!platform) {
      throw new BadRequestException(`La plataforma "${dto.platformSlug}" no existe`);
    }

    const game = dto.gameId
      ? await this.games.findById(dto.gameId)
      : dto.gameName
        ? await this.games.findOrCreateByName(dto.gameName)
        : null;

    if (!game) {
      throw new BadRequestException('Indica un juego del catalogo o el nombre de uno nuevo');
    }

    // El juego debe existir en esa plataforma para poder colgarle logros.
    await this.ensureGamePlatform(game.id, platform.id);

    const completed = dto.completed ?? false;

    try {
      const created = await this.prisma.userGame.create({
        data: {
          userId,
          gameId: game.id,
          platformId: platform.id,
          playtimeMinutes: dto.playtimeMinutes ?? 0,
          completed,
          completedAt: completed ? this.parseDate(dto.completedAt) ?? new Date() : null,
          completionType: completed
            ? (dto.completionType ?? completionTypeFor(platform.slug))
            : null,
          completionPercentage: completed ? 100 : 0,
          completionCriteria: dto.completionCriteria?.trim() || null,
          notes: dto.notes?.trim() || null,
          source: 'MANUAL',
        },
        select: summarySelect,
      });

      await this.recordActivity(userId, created.id, completed, game.name, platform.slug);

      return toSummary(created);
    } catch (error) {
      if (violatesUniqueField(error, 'gameId')) {
        throw new BadRequestException('Ese juego ya esta en tu perfil para esa plataforma');
      }
      throw error;
    }
  }

  async update(
    userId: string,
    userGameId: string,
    dto: UpdateUserGameDto,
  ): Promise<UserGameSummary> {
    const existing = await this.requireOwned(userId, userGameId);

    const data: Prisma.UserGameUpdateInput = {};

    if (dto.playtimeMinutes !== undefined) {
      data.playtimeMinutes = Math.max(0, dto.playtimeMinutes);
    }
    if (dto.completionCriteria !== undefined) {
      data.completionCriteria = dto.completionCriteria?.trim() || null;
    }
    if (dto.notes !== undefined) {
      data.notes = dto.notes?.trim() || null;
    }

    if (dto.completed !== undefined && dto.completed !== existing.completed) {
      data.completed = dto.completed;

      if (dto.completed) {
        data.completedAt = this.parseDate(dto.completedAt) ?? new Date();
        data.completionType = dto.completionType ?? completionTypeFor(existing.platform.slug);
        // Sin logros importados, completar a mano significa 100%.
        if (existing.achievementsTotal === 0) {
          data.completionPercentage = 100;
        }
      } else {
        data.completedAt = null;
        data.completionType = null;
        if (existing.achievementsTotal === 0) {
          data.completionPercentage = 0;
        }
      }
    } else if (dto.completedAt !== undefined && existing.completed) {
      data.completedAt = this.parseDate(dto.completedAt);
    }

    if (dto.completionType !== undefined && existing.completed) {
      data.completionType = dto.completionType;
    }

    const updated = await this.prisma.userGame.update({
      where: { id: userGameId },
      data,
      select: summarySelect,
    });

    const justCompleted = dto.completed === true && !existing.completed;
    if (justCompleted) {
      await this.recordActivity(userId, userGameId, true, existing.game.name, existing.platform.slug);
      await this.goals.completeGoalsForUserGame(userId, userGameId, existing.game.name);
    }

    return toSummary(updated);
  }

  async remove(userId: string, userGameId: string): Promise<void> {
    await this.requireOwned(userId, userGameId);
    await this.prisma.userGame.delete({ where: { id: userGameId } });
  }

  // -------------------------------------------------------------------------

  private async requireOwned(userId: string, userGameId: string) {
    const userGame = await this.prisma.userGame.findUnique({
      where: { id: userGameId },
      select: {
        id: true,
        userId: true,
        completed: true,
        achievementsTotal: true,
        game: { select: { name: true } },
        platform: { select: { slug: true } },
      },
    });

    if (!userGame) {
      throw new NotFoundException('Ese juego no esta en tu perfil');
    }
    if (userGame.userId !== userId) {
      throw new ForbiddenException('Ese juego pertenece a otro perfil');
    }

    return userGame;
  }

  private async ensureGamePlatform(gameId: string, platformId: string) {
    const existing = await this.prisma.gamePlatform.findUnique({
      where: { gameId_platformId: { gameId, platformId } },
      select: { id: true },
    });

    if (existing) return existing;

    return this.prisma.gamePlatform.create({
      data: { gameId, platformId },
      select: { id: true },
    });
  }

  private async recordActivity(
    userId: string,
    userGameId: string,
    completed: boolean,
    gameName: string,
    platformSlug: string,
  ) {
    await this.prisma.activity.create({
      data: {
        userId,
        type: completed ? ActivityType.GAME_COMPLETED : ActivityType.GAME_STARTED,
        entityId: userGameId,
        metadata: { gameName, platform: platformSlug },
      },
    });
  }

  private parseDate(value: string | null | undefined): Date | null {
    if (!value) return null;
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) {
      throw new BadRequestException('La fecha de completado no es valida');
    }
    return date;
  }

  private orderFor(sort: ListUserGamesDto['sort']): Prisma.UserGameOrderByWithRelationInput[] {
    switch (sort) {
      case 'name':
        return [{ game: { name: 'asc' } }, { id: 'asc' }];
      case 'playtime':
        return [{ playtimeMinutes: 'desc' }, { id: 'asc' }];
      case 'completion':
        return [{ completionPercentage: 'desc' }, { id: 'asc' }];
      default:
        return [{ updatedAt: 'desc' }, { id: 'asc' }];
    }
  }
}

function toSummary(row: SummaryRow): UserGameSummary {
  const goal = row.goals[0];

  return {
    id: row.id,
    game: row.game,
    platform: {
      slug: row.platform.slug as UserGameSummary['platform']['slug'],
      name: row.platform.name,
    },
    playtimeMinutes: row.playtimeMinutes,
    achievementsUnlocked: row.achievementsUnlocked,
    achievementsTotal: row.achievementsTotal,
    completionPercentage: row.completionPercentage,
    completed: row.completed,
    completedAt: row.completedAt?.toISOString() ?? null,
    completionType: row.completionType,
    completionCriteria: row.completionCriteria,
    notes: row.notes,
    source: row.source,
    updatedAt: row.updatedAt.toISOString(),
    goal: goal
      ? {
          id: goal.id,
          status: goal.status,
          targetDate: goal.targetDate?.toISOString() ?? null,
          notes: goal.notes,
          createdAt: goal.createdAt.toISOString(),
          completedAt: goal.completedAt?.toISOString() ?? null,
          hasPlan: goal._count.steps > 0,
        }
      : null,
  };
}

export { toSummary as toUserGameSummary, summarySelect as userGameSummarySelect };
