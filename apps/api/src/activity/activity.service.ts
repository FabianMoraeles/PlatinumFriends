import { Injectable } from '@nestjs/common';
import type { ActivityEvent } from '@gc/types';
import { PrismaService } from '../prisma/prisma.service';
import { FriendsService, publicUserSelect, toPublicUser } from '../social/friends.service';

@Injectable()
export class ActivityService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly friends: FriendsService,
  ) {}

  /**
   * Feed del usuario y de sus amigos. Se guardan eventos estructurados y el
   * texto lo compone la interfaz, como pide la seccion 15.
   */
  async feedFor(userId: string, limit = 30): Promise<ActivityEvent[]> {
    const friendIds = await this.friends.friendIds(userId);

    const rows = await this.prisma.activity.findMany({
      where: { userId: { in: [userId, ...friendIds] } },
      orderBy: { createdAt: 'desc' },
      take: Math.min(limit, 100),
      select: {
        id: true,
        type: true,
        entityId: true,
        metadata: true,
        createdAt: true,
        user: { select: publicUserSelect },
      },
    });

    return rows.map((row) => ({
      id: row.id,
      type: row.type,
      createdAt: row.createdAt.toISOString(),
      user: toPublicUser(row.user),
      entityId: row.entityId,
      metadata: (row.metadata as Record<string, unknown> | null) ?? null,
    }));
  }

  /** Actividad de un solo perfil, para su pagina publica. */
  async forUser(username: string, limit = 20): Promise<ActivityEvent[]> {
    const rows = await this.prisma.activity.findMany({
      where: { user: { username: username.toLowerCase() } },
      orderBy: { createdAt: 'desc' },
      take: Math.min(limit, 50),
      select: {
        id: true,
        type: true,
        entityId: true,
        metadata: true,
        createdAt: true,
        user: { select: publicUserSelect },
      },
    });

    return rows.map((row) => ({
      id: row.id,
      type: row.type,
      createdAt: row.createdAt.toISOString(),
      user: toPublicUser(row.user),
      entityId: row.entityId,
      metadata: (row.metadata as Record<string, unknown> | null) ?? null,
    }));
  }
}
