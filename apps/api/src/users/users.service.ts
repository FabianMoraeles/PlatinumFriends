import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '@gc/database';
import type { CurrentUser, PublicUser, ThemeKey, UsernameAvailability } from '@gc/types';
import { PrismaService } from '../prisma/prisma.service';
import { violatesUniqueField } from '../prisma/prisma-errors';
import { normalizeUsername, validateUsername } from '../auth/username.util';
import type { UpdateProfileDto } from './dto/update-profile.dto';

@Injectable()
export class UsersService {
  constructor(private readonly prisma: PrismaService) {}

  readonly currentUserSelect = {
    id: true,
    username: true,
    displayName: true,
    avatarUrl: true,
    bio: true,
    theme: true,
    onboardedAt: true,
    createdAt: true,
    identities: { select: { provider: true, providerUsername: true } },
  } satisfies Prisma.UserSelect;

  private readonly publicUserSelect = {
    id: true,
    username: true,
    displayName: true,
    avatarUrl: true,
    bio: true,
    createdAt: true,
  } satisfies Prisma.UserSelect;

  async findCurrentById(userId: string): Promise<CurrentUser> {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: this.currentUserSelect,
    });

    if (!user) {
      throw new NotFoundException('Usuario no encontrado');
    }

    return this.toCurrentUser(user);
  }

  async findPublicByUsername(username: string): Promise<PublicUser> {
    const user = await this.prisma.user.findUnique({
      where: { username: username.toLowerCase() },
      select: this.publicUserSelect,
    });

    if (!user) {
      throw new NotFoundException('Perfil no encontrado');
    }

    return {
      id: user.id,
      username: user.username,
      displayName: user.displayName,
      avatarUrl: user.avatarUrl,
      bio: user.bio,
      createdAt: user.createdAt.toISOString(),
    };
  }

  async updateProfile(userId: string, dto: UpdateProfileDto): Promise<CurrentUser> {
    const data: Prisma.UserUpdateInput = {};

    if (dto.username !== undefined) {
      const username = normalizeUsername(dto.username);
      const validation = validateUsername(username);
      if (!validation.valid) {
        throw new BadRequestException(validation.reason);
      }
      data.username = username;
    }

    if (dto.displayName !== undefined) {
      const displayName = dto.displayName.trim();
      if (!displayName) {
        throw new BadRequestException('El nombre visible no puede estar vacio');
      }
      data.displayName = displayName;
    }

    if (dto.bio !== undefined) {
      data.bio = dto.bio?.trim() || null;
    }

    if (dto.avatarUrl !== undefined) {
      data.avatarUrl = dto.avatarUrl || null;
    }

    if (dto.theme !== undefined) {
      data.theme = dto.theme;
    }

    if (dto.completeOnboarding) {
      data.onboardedAt = new Date();
    }

    try {
      const user = await this.prisma.user.update({
        where: { id: userId },
        data,
        select: this.currentUserSelect,
      });
      return this.toCurrentUser(user);
    } catch (error) {
      if (violatesUniqueField(error, 'username')) {
        throw new ConflictException('Ese username ya esta en uso');
      }
      throw error;
    }
  }

  /**
   * El propio username del usuario cuenta como disponible: asi el formulario
   * de onboarding no se bloquea cuando no se cambia nada.
   */
  async checkUsernameAvailability(
    rawUsername: string,
    requesterId: string,
  ): Promise<UsernameAvailability> {
    const username = normalizeUsername(rawUsername);
    const validation = validateUsername(username);

    if (!validation.valid) {
      return { username, available: false, reason: validation.reason };
    }

    const owner = await this.prisma.user.findUnique({
      where: { username },
      select: { id: true },
    });

    if (owner && owner.id !== requesterId) {
      return { username, available: false, reason: 'Ese username ya esta en uso' };
    }

    return { username, available: true };
  }

  toCurrentUser(user: Prisma.UserGetPayload<{ select: UsersService['currentUserSelect'] }>): CurrentUser {
    return {
      id: user.id,
      username: user.username,
      displayName: user.displayName,
      avatarUrl: user.avatarUrl,
      bio: user.bio,
      theme: user.theme as ThemeKey,
      createdAt: user.createdAt.toISOString(),
      onboarded: user.onboardedAt !== null,
      identities: user.identities.map((identity) => ({
        provider: identity.provider.toLowerCase() as CurrentUser['identities'][number]['provider'],
        providerUsername: identity.providerUsername,
      })),
    };
  }
}
