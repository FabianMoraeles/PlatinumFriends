import { ConflictException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { CircleRole, Prisma } from '@gc/database';
import type { CircleDetail, CircleMemberEntry, CircleSummary, RankingEntry, RankingMetric, Rankings } from '@gc/types';
import { PrismaService } from '../prisma/prisma.service';
import { violatesUniqueField } from '../prisma/prisma-errors';
import { StatsService } from '../stats/stats.service';
import { publicUserSelect, toPublicUser } from './friends.service';
import { slugifyGameName } from '../games/game-slug';

@Injectable()
export class CirclesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly stats: StatsService,
  ) {}

  async listForUser(userId: string): Promise<CircleSummary[]> {
    const memberships = await this.prisma.circleMember.findMany({
      where: { userId },
      select: {
        role: true,
        circle: {
          select: {
            id: true,
            name: true,
            slug: true,
            _count: { select: { members: true } },
          },
        },
      },
      orderBy: { joinedAt: 'asc' },
    });

    return memberships.map((membership) => ({
      id: membership.circle.id,
      name: membership.circle.name,
      slug: membership.circle.slug,
      memberCount: membership.circle._count.members,
      role: membership.role,
    }));
  }

  async create(userId: string, name: string): Promise<CircleSummary> {
    const trimmed = name.trim();
    const slug = await this.uniqueSlug(trimmed);

    const circle = await this.prisma.circle.create({
      data: {
        name: trimmed,
        slug,
        ownerId: userId,
        members: { create: { userId, role: CircleRole.OWNER } },
      },
      select: { id: true, name: true, slug: true, _count: { select: { members: true } } },
    });

    return {
      id: circle.id,
      name: circle.name,
      slug: circle.slug,
      memberCount: circle._count.members,
      role: CircleRole.OWNER,
    };
  }

  /**
   * Un circulo solo lo ve quien pertenece a el. Es la promesa de "circulos
   * privados" de la seccion 14.
   */
  async detail(userId: string, circleId: string): Promise<CircleDetail> {
    const circle = await this.requireMembership(userId, circleId);

    const members = await this.prisma.circleMember.findMany({
      where: { circleId },
      select: { role: true, joinedAt: true, user: { select: publicUserSelect } },
    });

    const entries: CircleMemberEntry[] = await Promise.all(
      members.map(async (member) => ({
        user: toPublicUser(member.user),
        role: member.role,
        joinedAt: member.joinedAt.toISOString(),
        stats: await this.stats.compactFor(member.user.id),
      })),
    );

    entries.sort((a, b) => b.stats.completedGames - a.stats.completedGames);

    return {
      id: circle.id,
      name: circle.name,
      slug: circle.slug,
      memberCount: entries.length,
      role: circle.role,
      members: entries,
    };
  }

  async addMember(userId: string, circleId: string, username: string): Promise<CircleDetail> {
    const membership = await this.requireMembership(userId, circleId);

    if (membership.role === CircleRole.MEMBER) {
      throw new ForbiddenException('Solo el dueno o un admin pueden anadir gente');
    }

    const target = await this.prisma.user.findUnique({
      where: { username: username.trim().toLowerCase() },
      select: { id: true },
    });

    if (!target) {
      throw new NotFoundException('No existe nadie con ese username');
    }

    try {
      await this.prisma.circleMember.create({
        data: { circleId, userId: target.id, role: CircleRole.MEMBER },
      });
    } catch (error) {
      if (violatesUniqueField(error, 'circleId')) {
        throw new ConflictException('Esa persona ya esta en el circulo');
      }
      throw error;
    }

    return this.detail(userId, circleId);
  }

  async removeMember(userId: string, circleId: string, targetUserId: string): Promise<void> {
    const membership = await this.requireMembership(userId, circleId);

    // Cualquiera puede salirse; para echar a otro hace falta mando.
    const isSelf = targetUserId === userId;
    if (!isSelf && membership.role === CircleRole.MEMBER) {
      throw new ForbiddenException('Solo el dueno o un admin pueden echar a alguien');
    }

    const target = await this.prisma.circleMember.findUnique({
      where: { circleId_userId: { circleId, userId: targetUserId } },
      select: { role: true },
    });

    if (!target) {
      throw new NotFoundException('Esa persona no esta en el circulo');
    }
    if (target.role === CircleRole.OWNER) {
      throw new ForbiddenException('El dueno no puede salir del circulo');
    }

    await this.prisma.circleMember.delete({
      where: { circleId_userId: { circleId, userId: targetUserId } },
    });
  }

  /**
   * Rankings del circulo. Son varios independientes a proposito (seccion 17):
   * un unico marcador de "mas completados" premia terminar juegos cortos.
   */
  async rankings(userId: string, circleId: string, metric: RankingMetric): Promise<Rankings> {
    await this.requireMembership(userId, circleId);

    const members = await this.prisma.circleMember.findMany({
      where: { circleId },
      select: { user: { select: publicUserSelect } },
    });

    const entries: RankingEntry[] = await Promise.all(
      members.map(async (member) => ({
        user: toPublicUser(member.user),
        value: await this.stats.metricFor(member.user.id, metric),
      })),
    );

    entries.sort((a, b) => b.value - a.value);

    return { metric, entries };
  }

  private async requireMembership(userId: string, circleId: string) {
    const circle = await this.prisma.circle.findUnique({
      where: { id: circleId },
      select: {
        id: true,
        name: true,
        slug: true,
        members: { where: { userId }, select: { role: true }, take: 1 },
      },
    });

    if (!circle) {
      throw new NotFoundException('Ese circulo no existe');
    }

    const role = circle.members[0]?.role;
    if (!role) {
      throw new ForbiddenException('No perteneces a ese circulo');
    }

    return { id: circle.id, name: circle.name, slug: circle.slug, role };
  }

  private async uniqueSlug(name: string): Promise<string> {
    const base = slugifyGameName(name);

    for (let attempt = 0; attempt < 50; attempt += 1) {
      const slug = attempt === 0 ? base : `${base}-${attempt + 1}`;
      const taken = await this.prisma.circle.findUnique({ where: { slug }, select: { id: true } });
      if (!taken) {
        return slug;
      }
    }

    return `${base}-${Date.now()}`;
  }
}

export type { Prisma };
