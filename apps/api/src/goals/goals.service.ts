import { ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { ActivityType, GoalStatus, Prisma } from '@gc/database';
import type { Goal } from '@gc/types';
import { PrismaService } from '../prisma/prisma.service';
import type { CreateGoalDto } from './dto/create-goal.dto';
import type { UpdateGoalDto } from './dto/update-goal.dto';

const ACTIVE_STATUSES: GoalStatus[] = [
  GoalStatus.PLANNED,
  GoalStatus.IN_PROGRESS,
  GoalStatus.PAUSED,
];

/**
 * Funcion en vez de constante: el "ya lo tienes" de un paso del plan viene de
 * unlockedAt de ESTE usuario, y una constante estatica no puede filtrar por
 * un userId que cambia en cada llamada.
 */
function goalSelect(userId: string) {
  return {
    id: true,
    status: true,
    targetDate: true,
    notes: true,
    createdAt: true,
    completedAt: true,
    planSummary: true,
    planGeneratedAt: true,
    steps: {
      orderBy: { order: 'asc' as const },
      select: {
        id: true,
        order: true,
        title: true,
        description: true,
        done: true,
        doneAt: true,
        achievement: {
          select: { userAchievements: { where: { userId }, select: { unlocked: true }, take: 1 } },
        },
      },
    },
    userGame: {
      select: {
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
      },
    },
  } satisfies Prisma.GoalSelect;
}

type GoalRow = Prisma.GoalGetPayload<{ select: ReturnType<typeof goalSelect> }>;

@Injectable()
export class GoalsService {
  constructor(private readonly prisma: PrismaService) {}

  async list(userId: string, status?: GoalStatus): Promise<Goal[]> {
    const goals = await this.prisma.goal.findMany({
      where: { userId, ...(status ? { status } : {}) },
      select: goalSelect(userId),
      orderBy: [{ status: 'asc' }, { targetDate: 'asc' }, { createdAt: 'desc' }],
    });

    return goals.map(toGoal);
  }

  async findOne(userId: string, goalId: string): Promise<Goal> {
    await this.requireOwnedGoal(userId, goalId);

    const goal = await this.prisma.goal.findUniqueOrThrow({
      where: { id: goalId },
      select: goalSelect(userId),
    });

    return toGoal(goal);
  }

  async create(userId: string, dto: CreateGoalDto): Promise<Goal> {
    const userGame = await this.requireOwnedUserGame(userId, dto.userGameId);

    // Una meta por juego: si ya existe una viva, se reutiliza en vez de
    // acumular duplicados que luego ensucian el dashboard.
    const existing = await this.prisma.goal.findFirst({
      where: { userId, userGameId: dto.userGameId, status: { in: ACTIVE_STATUSES } },
      select: { id: true },
    });

    if (existing) {
      return this.update(userId, existing.id, {
        status: dto.status,
        targetDate: dto.targetDate,
        notes: dto.notes,
      });
    }

    const goal = await this.prisma.goal.create({
      data: {
        userId,
        userGameId: dto.userGameId,
        status: dto.status ?? GoalStatus.PLANNED,
        targetDate: parseDate(dto.targetDate),
        notes: dto.notes?.trim() || null,
      },
      select: goalSelect(userId),
    });

    await this.prisma.activity.create({
      data: {
        userId,
        type: ActivityType.GOAL_CREATED,
        entityId: goal.id,
        metadata: { gameName: userGame.game.name, platform: userGame.platform.slug },
      },
    });

    return toGoal(goal);
  }

  async update(userId: string, goalId: string, dto: UpdateGoalDto): Promise<Goal> {
    const existing = await this.requireOwnedGoal(userId, goalId);

    const data: Prisma.GoalUpdateInput = {};

    if (dto.status !== undefined) {
      data.status = dto.status;
      data.completedAt = dto.status === GoalStatus.COMPLETED ? (existing.completedAt ?? new Date()) : null;
    }
    if (dto.targetDate !== undefined) {
      data.targetDate = parseDate(dto.targetDate);
    }
    if (dto.notes !== undefined) {
      data.notes = dto.notes?.trim() || null;
    }

    const goal = await this.prisma.goal.update({
      where: { id: goalId },
      data,
      select: goalSelect(userId),
    });

    const justCompleted =
      dto.status === GoalStatus.COMPLETED && existing.status !== GoalStatus.COMPLETED;

    if (justCompleted) {
      await this.recordGoalCompleted(userId, goalId, goal.userGame.game.name);
    }

    return toGoal(goal);
  }

  async remove(userId: string, goalId: string): Promise<void> {
    await this.requireOwnedGoal(userId, goalId);
    await this.prisma.goal.delete({ where: { id: goalId } });
  }

  /**
   * Cierra las metas vivas de un juego que se acaba de completar.
   *
   * Lo llaman tanto la sincronizacion de Steam como el marcado manual: si
   * conseguiste el 100%, la meta esta cumplida y no tiene sentido que el
   * usuario tenga que cerrarla a mano.
   */
  async completeGoalsForUserGame(
    userId: string,
    userGameId: string,
    gameName: string,
  ): Promise<number> {
    const open = await this.prisma.goal.findMany({
      where: { userId, userGameId, status: { in: ACTIVE_STATUSES } },
      select: { id: true },
    });

    if (open.length === 0) {
      return 0;
    }

    const now = new Date();
    await this.prisma.goal.updateMany({
      where: { id: { in: open.map((goal) => goal.id) } },
      data: { status: GoalStatus.COMPLETED, completedAt: now },
    });

    for (const goal of open) {
      await this.recordGoalCompleted(userId, goal.id, gameName);
    }

    return open.length;
  }

  // -------------------------------------------------------------------------

  private async recordGoalCompleted(userId: string, goalId: string, gameName: string) {
    await this.prisma.activity.create({
      data: {
        userId,
        type: ActivityType.GOAL_COMPLETED,
        entityId: goalId,
        metadata: { gameName },
      },
    });
  }

  private async requireOwnedGoal(userId: string, goalId: string) {
    const goal = await this.prisma.goal.findUnique({
      where: { id: goalId },
      select: { id: true, userId: true, status: true, completedAt: true },
    });

    if (!goal) {
      throw new NotFoundException('Esa meta no existe');
    }
    if (goal.userId !== userId) {
      throw new ForbiddenException('Esa meta pertenece a otro perfil');
    }

    return goal;
  }

  private async requireOwnedUserGame(userId: string, userGameId: string) {
    const userGame = await this.prisma.userGame.findUnique({
      where: { id: userGameId },
      select: {
        id: true,
        userId: true,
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
}

function toGoal(row: GoalRow): Goal {
  const userGame = row.userGame;
  const remaining =
    userGame.achievementsTotal > 0
      ? Math.max(0, userGame.achievementsTotal - userGame.achievementsUnlocked)
      : null;

  return {
    id: row.id,
    status: row.status,
    targetDate: row.targetDate?.toISOString() ?? null,
    notes: row.notes,
    createdAt: row.createdAt.toISOString(),
    completedAt: row.completedAt?.toISOString() ?? null,
    hasPlan: row.steps.length > 0,
    remainingAchievements: remaining,
    planSummary: row.planSummary,
    planGeneratedAt: row.planGeneratedAt?.toISOString() ?? null,
    planSteps: row.steps.map((step) => ({
      id: step.id,
      order: step.order,
      title: step.title,
      description: step.description,
      done: step.done,
      doneAt: step.doneAt?.toISOString() ?? null,
      achievementUnlocked: step.achievement ? (step.achievement.userAchievements[0]?.unlocked ?? false) : null,
    })),
    userGame: {
      id: userGame.id,
      game: userGame.game,
      platform: {
        slug: userGame.platform.slug as Goal['userGame']['platform']['slug'],
        name: userGame.platform.name,
      },
      playtimeMinutes: userGame.playtimeMinutes,
      achievementsUnlocked: userGame.achievementsUnlocked,
      achievementsTotal: userGame.achievementsTotal,
      completionPercentage: userGame.completionPercentage,
      completed: userGame.completed,
      completedAt: userGame.completedAt?.toISOString() ?? null,
      completionType: userGame.completionType,
      completionCriteria: userGame.completionCriteria,
      notes: userGame.notes,
      source: userGame.source,
      updatedAt: userGame.updatedAt.toISOString(),
      goal: null,
    },
  };
}

function parseDate(value: string | null | undefined): Date | null {
  if (!value) return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}
