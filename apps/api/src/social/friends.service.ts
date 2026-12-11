import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { FriendshipStatus, Prisma } from '@gc/database';
import type { FriendEdge, FriendsOverview, PublicUser } from '@gc/types';
import { PrismaService } from '../prisma/prisma.service';
import { violatesUniqueField } from '../prisma/prisma-errors';

const publicUserSelect = {
  id: true,
  username: true,
  displayName: true,
  avatarUrl: true,
  bio: true,
  createdAt: true,
} satisfies Prisma.UserSelect;

const friendshipSelect = {
  id: true,
  status: true,
  createdAt: true,
  requesterId: true,
  receiverId: true,
  requester: { select: publicUserSelect },
  receiver: { select: publicUserSelect },
} satisfies Prisma.FriendshipSelect;

type FriendshipRow = Prisma.FriendshipGetPayload<{ select: typeof friendshipSelect }>;

@Injectable()
export class FriendsService {
  constructor(private readonly prisma: PrismaService) {}

  async overview(userId: string): Promise<FriendsOverview> {
    const rows = await this.prisma.friendship.findMany({
      where: {
        OR: [{ requesterId: userId }, { receiverId: userId }],
        status: { not: FriendshipStatus.BLOCKED },
      },
      select: friendshipSelect,
      orderBy: { createdAt: 'desc' },
    });

    const friends: FriendEdge[] = [];
    const incoming: FriendEdge[] = [];
    const outgoing: FriendEdge[] = [];

    for (const row of rows) {
      const edge = toEdge(row, userId);
      if (row.status === FriendshipStatus.ACCEPTED) {
        friends.push(edge);
      } else if (edge.outgoing) {
        outgoing.push(edge);
      } else {
        incoming.push(edge);
      }
    }

    return { friends, incoming, outgoing };
  }

  /** Ids de los amigos aceptados. Lo usan circulos, feed y comparaciones. */
  async friendIds(userId: string): Promise<string[]> {
    const rows = await this.prisma.friendship.findMany({
      where: {
        status: FriendshipStatus.ACCEPTED,
        OR: [{ requesterId: userId }, { receiverId: userId }],
      },
      select: { requesterId: true, receiverId: true },
    });

    return rows.map((row) => (row.requesterId === userId ? row.receiverId : row.requesterId));
  }

  async areFriends(userId: string, otherId: string): Promise<boolean> {
    const row = await this.prisma.friendship.findFirst({
      where: {
        status: FriendshipStatus.ACCEPTED,
        OR: [
          { requesterId: userId, receiverId: otherId },
          { requesterId: otherId, receiverId: userId },
        ],
      },
      select: { id: true },
    });

    return Boolean(row);
  }

  async request(userId: string, username: string): Promise<FriendEdge> {
    const target = await this.prisma.user.findUnique({
      where: { username: username.trim().toLowerCase() },
      select: publicUserSelect,
    });

    if (!target) {
      throw new NotFoundException('No existe nadie con ese username');
    }
    if (target.id === userId) {
      throw new BadRequestException('No puedes enviarte una solicitud a ti mismo');
    }

    // Si ya existe la relacion en cualquier direccion, no se duplica.
    const existing = await this.prisma.friendship.findFirst({
      where: {
        OR: [
          { requesterId: userId, receiverId: target.id },
          { requesterId: target.id, receiverId: userId },
        ],
      },
      select: friendshipSelect,
    });

    if (existing) {
      if (existing.status === FriendshipStatus.ACCEPTED) {
        throw new ConflictException('Ya sois amigos');
      }
      if (existing.status === FriendshipStatus.BLOCKED) {
        throw new ForbiddenException('No se puede enviar la solicitud');
      }
      // Solicitud cruzada: si el otro ya la habia mandado, se acepta.
      if (existing.receiverId === userId) {
        return this.accept(userId, existing.id);
      }
      return toEdge(existing, userId);
    }

    try {
      const created = await this.prisma.friendship.create({
        data: { requesterId: userId, receiverId: target.id },
        select: friendshipSelect,
      });
      return toEdge(created, userId);
    } catch (error) {
      if (violatesUniqueField(error, 'requesterId')) {
        throw new ConflictException('Ya existe una solicitud con esa persona');
      }
      throw error;
    }
  }

  async accept(userId: string, friendshipId: string): Promise<FriendEdge> {
    const friendship = await this.requireInvolved(userId, friendshipId);

    if (friendship.receiverId !== userId) {
      throw new ForbiddenException('Solo quien recibe la solicitud puede aceptarla');
    }
    if (friendship.status === FriendshipStatus.ACCEPTED) {
      return toEdge(friendship, userId);
    }

    const updated = await this.prisma.friendship.update({
      where: { id: friendshipId },
      data: { status: FriendshipStatus.ACCEPTED },
      select: friendshipSelect,
    });

    return toEdge(updated, userId);
  }

  /** Sirve para rechazar, cancelar y eliminar: en los tres casos se borra. */
  async remove(userId: string, friendshipId: string): Promise<void> {
    await this.requireInvolved(userId, friendshipId);
    await this.prisma.friendship.delete({ where: { id: friendshipId } });
  }

  private async requireInvolved(userId: string, friendshipId: string): Promise<FriendshipRow> {
    const friendship = await this.prisma.friendship.findUnique({
      where: { id: friendshipId },
      select: friendshipSelect,
    });

    if (!friendship) {
      throw new NotFoundException('Esa solicitud no existe');
    }
    if (friendship.requesterId !== userId && friendship.receiverId !== userId) {
      throw new ForbiddenException('Esa solicitud no es tuya');
    }

    return friendship;
  }
}

function toEdge(row: FriendshipRow, viewerId: string): FriendEdge {
  const outgoing = row.requesterId === viewerId;
  const other = outgoing ? row.receiver : row.requester;

  return {
    id: row.id,
    status: row.status,
    outgoing,
    createdAt: row.createdAt.toISOString(),
    user: toPublicUser(other),
  };
}

export function toPublicUser(row: Prisma.UserGetPayload<{ select: typeof publicUserSelect }>): PublicUser {
  return {
    id: row.id,
    username: row.username,
    displayName: row.displayName,
    avatarUrl: row.avatarUrl,
    bio: row.bio,
    createdAt: row.createdAt.toISOString(),
  };
}

export { publicUserSelect };
