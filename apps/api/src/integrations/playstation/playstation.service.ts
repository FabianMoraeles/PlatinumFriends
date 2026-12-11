import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { PlaystationChallenge, PlaystationConnection } from '@gc/types';
import { PrismaService } from '../../prisma/prisma.service';
import { violatesUniqueField } from '../../prisma/prisma-errors';
import { PlaystationAdapter } from './playstation.adapter';
import { containsCode, verificationCode } from './verification-code';

/**
 * Vinculacion de la cuenta de PlayStation.
 *
 * Sony no ofrece un login para terceros como el OpenID de Steam, asi que la
 * propiedad se demuestra de otra forma: solo el dueno puede editar el "Acerca
 * de mi" de su perfil, y ahi pega un codigo que le damos.
 */
@Injectable()
export class PlaystationService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly adapter: PlaystationAdapter,
    private readonly config: ConfigService,
  ) {}

  /** Paso 1: encuentra la cuenta y entrega el codigo. Todavia no vincula nada. */
  async createChallenge(userId: string, onlineId: string): Promise<PlaystationChallenge> {
    const account = await this.adapter.findAccount(onlineId);
    if (!account) {
      throw new NotFoundException(`No encontramos a "${onlineId}" en PlayStation Network`);
    }

    return {
      accountId: account.externalUserId,
      onlineId: account.username ?? onlineId,
      avatarUrl: account.avatarUrl,
      code: this.codeFor(userId, account.externalUserId),
    };
  }

  /** Paso 2: lee el perfil y, si el codigo esta, vincula la cuenta. */
  async connect(userId: string, accountId: string): Promise<PlaystationConnection> {
    const platform = await this.playstationPlatform();
    const profile = await this.adapter.getProfile(accountId);

    // El accountId viene del navegador, pero el codigo depende de el: cambiarlo
    // exige que ese otro perfil tenga tambien el codigo.
    if (!containsCode(profile.aboutMe, this.codeFor(userId, accountId))) {
      throw new BadRequestException(
        'Todavia no vemos el codigo en tu "Acerca de mi". Guarda el cambio en PlayStation, espera un momento y vuelve a intentarlo.',
      );
    }

    const data = {
      externalUserId: accountId,
      username: profile.username,
      avatarUrl: profile.avatarUrl,
      isConnected: true,
    };

    try {
      await this.prisma.externalAccount.upsert({
        where: { userId_platformId: { userId, platformId: platform.id } },
        update: data,
        create: { ...data, userId, platformId: platform.id },
      });
    } catch (error) {
      if (violatesUniqueField(error, 'externalUserId')) {
        throw new ConflictException('Esa cuenta de PlayStation ya esta vinculada a otro perfil');
      }
      throw error;
    }

    return this.getConnection(userId);
  }

  async unlink(userId: string): Promise<PlaystationConnection> {
    const platform = await this.playstationPlatform();
    await this.prisma.externalAccount.deleteMany({ where: { userId, platformId: platform.id } });
    return this.getConnection(userId);
  }

  async getConnection(userId: string): Promise<PlaystationConnection> {
    const platform = await this.playstationPlatform();

    const account = await this.prisma.externalAccount.findUnique({
      where: { userId_platformId: { userId, platformId: platform.id } },
      select: {
        username: true,
        avatarUrl: true,
        lastSyncAt: true,
        lastSyncStatus: true,
        lastSyncError: true,
      },
    });

    // Solo los que vinieron de PSN: puede haber otros apuntados a mano.
    const importedGames = account
      ? await this.prisma.userGame.count({
          where: { userId, platformId: platform.id, source: 'PLAYSTATION_API' },
        })
      : 0;

    return {
      connected: Boolean(account),
      serviceConfigured: this.adapter.isConfigured(),
      onlineId: account?.username ?? null,
      avatarUrl: account?.avatarUrl ?? null,
      lastSyncAt: account?.lastSyncAt?.toISOString() ?? null,
      lastSyncStatus: account?.lastSyncStatus ?? null,
      lastSyncError: account?.lastSyncError ?? null,
      importedGames,
    };
  }

  // -------------------------------------------------------------------------

  private codeFor(userId: string, accountId: string): string {
    return verificationCode(this.config.getOrThrow<string>('API_JWT_SECRET'), userId, accountId);
  }

  private async playstationPlatform() {
    const platform = await this.prisma.platform.findUnique({
      where: { slug: this.adapter.platformSlug },
      select: { id: true },
    });

    if (!platform) {
      throw new BadRequestException('Falta la plataforma "playstation". Ejecuta pnpm db:seed.');
    }

    return platform;
  }
}
