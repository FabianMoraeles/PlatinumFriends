import { Injectable, Logger, NotFoundException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { AuthProvider } from '@gc/database';
import type { SessionGrant } from '@gc/types';
import { PrismaService } from '../prisma/prisma.service';
import { violatesUniqueField } from '../prisma/prisma-errors';
import { UsersService } from '../users/users.service';
import { buildUsernameSeed, usernameCandidate } from './username.util';
import type { OAuthLoginDto } from './dto/oauth-login.dto';

const MAX_USERNAME_ATTEMPTS = 25;

@Injectable()
export class AuthService {
  private readonly logger = new Logger(AuthService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly users: UsersService,
    private readonly jwt: JwtService,
    private readonly config: ConfigService,
  ) {}

  /**
   * Punto de entrada del login social. Es idempotente: el mismo usuario de
   * Discord siempre cae en la misma cuenta de Game Circle.
   */
  async loginWithOAuth(dto: OAuthLoginDto): Promise<SessionGrant> {
    const provider = AuthProvider.DISCORD;

    const existing = await this.prisma.authIdentity.findUnique({
      where: {
        provider_providerAccountId: {
          provider,
          providerAccountId: dto.providerAccountId,
        },
      },
      select: { userId: true },
    });

    if (existing) {
      // Login recurrente: refrescamos lo que pudo cambiar en Discord, pero
      // nunca pisamos el perfil que el usuario edito en Game Circle.
      await this.prisma.authIdentity.update({
        where: {
          provider_providerAccountId: { provider, providerAccountId: dto.providerAccountId },
        },
        data: {
          email: dto.email ?? null,
          providerUsername: dto.providerUsername ?? null,
          avatarUrl: dto.avatarUrl ?? null,
        },
      });

      const user = await this.users.findCurrentById(existing.userId);
      return this.grantFor(user, false);
    }

    const created = await this.createUserWithIdentity(dto);
    this.logger.log(`Perfil creado desde ${provider}: @${created.username}`);
    return this.grantFor(created, true);
  }

  /**
   * Reemite un access token sin repetir el OAuth. Lo llama el servidor de
   * Next.js cuando el token guardado en la sesion esta por expirar.
   */
  async refresh(userId: string): Promise<SessionGrant> {
    const user = await this.users.findCurrentById(userId);
    return this.grantFor(user, false);
  }

  private async createUserWithIdentity(dto: OAuthLoginDto) {
    const seed = buildUsernameSeed(dto.providerUsername, dto.displayName);

    for (let attempt = 0; attempt < MAX_USERNAME_ATTEMPTS; attempt += 1) {
      const username = usernameCandidate(seed, attempt);

      try {
        const user = await this.prisma.user.create({
          data: {
            username,
            displayName: dto.displayName.slice(0, 60) || username,
            avatarUrl: dto.avatarUrl ?? null,
            identities: {
              create: {
                provider: AuthProvider.DISCORD,
                providerAccountId: dto.providerAccountId,
                email: dto.email ?? null,
                providerUsername: dto.providerUsername ?? null,
                avatarUrl: dto.avatarUrl ?? null,
              },
            },
            activities: {
              create: { type: 'PROFILE_CREATED', metadata: { provider: 'discord' } },
            },
          },
          select: this.users.currentUserSelect,
        });

        return this.users.toCurrentUser(user);
      } catch (error) {
        if (violatesUniqueField(error, 'username')) {
          continue;
        }
        if (violatesUniqueField(error, 'providerAccountId')) {
          // Otra peticion del mismo login llego primero: reutilizamos su cuenta.
          const identity = await this.prisma.authIdentity.findUnique({
            where: {
              provider_providerAccountId: {
                provider: AuthProvider.DISCORD,
                providerAccountId: dto.providerAccountId,
              },
            },
            select: { userId: true },
          });
          if (identity) {
            return this.users.findCurrentById(identity.userId);
          }
        }
        throw error;
      }
    }

    throw new Error(`No se encontro un username libre a partir de "${seed}"`);
  }

  private async grantFor(
    user: Awaited<ReturnType<UsersService['findCurrentById']>>,
    isNewUser: boolean,
  ): Promise<SessionGrant> {
    if (!user) {
      throw new NotFoundException('Usuario no encontrado');
    }

    const ttl = this.config.get<number>('ACCESS_TOKEN_TTL_SECONDS') ?? 60 * 60 * 24 * 7;
    const accessToken = await this.jwt.signAsync(
      { sub: user.id, username: user.username },
      { expiresIn: ttl },
    );

    return {
      user,
      accessToken,
      accessTokenExpiresAt: Date.now() + ttl * 1000,
      isNewUser,
    };
  }
}
