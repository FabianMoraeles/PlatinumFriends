import { BadRequestException, ConflictException, Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import type { SteamConnection } from '@gc/types';
import { PrismaService } from '../../prisma/prisma.service';
import { violatesUniqueField } from '../../prisma/prisma-errors';
import { SteamAdapter } from './steam.adapter';
import { buildAuthorizationUrl, verifyAssertion } from './steam-openid';

/** El estado del OpenID caduca pronto: solo tiene que sobrevivir al redirect. */
const STATE_TTL_SECONDS = 600;

@Injectable()
export class SteamService {
  private readonly logger = new Logger(SteamService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly adapter: SteamAdapter,
    private readonly jwt: JwtService,
    private readonly config: ConfigService,
  ) {}

  /**
   * URL a la que mandar al navegador. El `state` es un JWT corto con el id del
   * usuario: Steam nos lo devuelve intacto y asi sabemos a quien vincular sin
   * guardar sesion en el backend.
   */
  async buildConnectUrl(userId: string): Promise<{ url: string }> {
    const state = await this.jwt.signAsync(
      { sub: userId, purpose: 'steam-connect' },
      { expiresIn: STATE_TTL_SECONDS },
    );

    const returnTo = new URL(this.callbackUrl());
    returnTo.searchParams.set('state', state);

    return { url: buildAuthorizationUrl(returnTo.toString(), this.realm()) };
  }

  /**
   * Vuelta de Steam. Devuelve la URL del frontend a la que redirigir, con el
   * resultado en la query para que la pagina pueda contarlo.
   */
  async handleCallback(params: Record<string, string | undefined>): Promise<string> {
    const settingsUrl = new URL('/settings/integrations', this.webUrl());

    const userId = await this.userIdFromState(params.state);
    if (!userId) {
      settingsUrl.searchParams.set('steam', 'expired');
      return settingsUrl.toString();
    }

    const verification = await verifyAssertion(params);
    if (!verification.ok) {
      this.logger.warn(`Verificacion de Steam fallida: ${verification.reason}`);
      settingsUrl.searchParams.set('steam', 'error');
      return settingsUrl.toString();
    }

    try {
      await this.linkAccount(userId, verification.steamId);
      settingsUrl.searchParams.set('steam', 'connected');
    } catch (error) {
      settingsUrl.searchParams.set(
        'steam',
        error instanceof ConflictException ? 'taken' : 'error',
      );
    }

    return settingsUrl.toString();
  }

  /**
   * Guarda la vinculacion. El perfil publico solo se pide si hay API key: sin
   * ella se puede vincular igualmente, solo que sin nombre ni avatar.
   */
  async linkAccount(userId: string, steamId: string): Promise<SteamConnection> {
    const platform = await this.steamPlatform();

    let username: string | null = null;
    let avatarUrl: string | null = null;
    let profileUrl: string | null = `https://steamcommunity.com/profiles/${steamId}`;

    if (this.adapter.isConfigured()) {
      try {
        const profile = await this.adapter.getProfile(steamId);
        username = profile.username;
        avatarUrl = profile.avatarUrl;
        profileUrl = profile.profileUrl ?? profileUrl;
      } catch (error) {
        this.logger.warn(`No se pudo leer el perfil de Steam ${steamId}: ${String(error)}`);
      }
    }

    try {
      await this.prisma.externalAccount.upsert({
        where: { userId_platformId: { userId, platformId: platform.id } },
        update: { externalUserId: steamId, username, avatarUrl, profileUrl, isConnected: true },
        create: {
          userId,
          platformId: platform.id,
          externalUserId: steamId,
          username,
          avatarUrl,
          profileUrl,
        },
      });
    } catch (error) {
      if (violatesUniqueField(error, 'externalUserId')) {
        throw new ConflictException('Esa cuenta de Steam ya esta vinculada a otro perfil');
      }
      throw error;
    }

    return this.getConnection(userId);
  }

  async unlink(userId: string): Promise<SteamConnection> {
    const platform = await this.steamPlatform();

    await this.prisma.externalAccount.deleteMany({
      where: { userId, platformId: platform.id },
    });

    return this.getConnection(userId);
  }

  async getConnection(userId: string): Promise<SteamConnection> {
    const platform = await this.steamPlatform();

    const account = await this.prisma.externalAccount.findUnique({
      where: { userId_platformId: { userId, platformId: platform.id } },
      select: {
        externalUserId: true,
        username: true,
        avatarUrl: true,
        profileUrl: true,
        lastSyncAt: true,
        lastSyncStatus: true,
        lastSyncError: true,
      },
    });

    const importedGames = account
      ? await this.prisma.userGame.count({ where: { userId, platformId: platform.id } })
      : 0;

    return {
      connected: Boolean(account),
      apiKeyConfigured: this.adapter.isConfigured(),
      steamId: account?.externalUserId ?? null,
      username: account?.username ?? null,
      avatarUrl: account?.avatarUrl ?? null,
      profileUrl: account?.profileUrl ?? null,
      lastSyncAt: account?.lastSyncAt?.toISOString() ?? null,
      lastSyncStatus: account?.lastSyncStatus ?? null,
      lastSyncError: account?.lastSyncError ?? null,
      importedGames,
    };
  }

  // -------------------------------------------------------------------------

  private async userIdFromState(state: string | undefined): Promise<string | null> {
    if (!state) return null;

    try {
      const payload = await this.jwt.verifyAsync<{ sub: string; purpose?: string }>(state);
      return payload.purpose === 'steam-connect' ? payload.sub : null;
    } catch {
      return null;
    }
  }

  private async steamPlatform() {
    const platform = await this.prisma.platform.findUnique({
      where: { slug: 'steam' },
      select: { id: true },
    });

    if (!platform) {
      throw new BadRequestException('Falta la plataforma "steam". Ejecuta pnpm db:seed.');
    }

    return platform;
  }

  private callbackUrl(): string {
    return `${this.apiPublicUrl()}/integrations/steam/callback`;
  }

  private apiPublicUrl(): string {
    return this.config.get<string>('API_PUBLIC_URL') ?? 'http://localhost:4000/api/v1';
  }

  private webUrl(): string {
    return this.config.get<string>('WEB_URL') ?? 'http://localhost:3000';
  }

  private realm(): string {
    return new URL(this.apiPublicUrl()).origin;
  }
}
