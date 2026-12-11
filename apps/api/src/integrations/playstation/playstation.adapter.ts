import { HttpException, Injectable, Logger } from '@nestjs/common';
import type {
  AchievementsResult,
  GamingPlatformAdapter,
  PlatformGame,
  PlatformProfile,
} from '../platform-adapter';
import { PsnClient } from './psn.client';
import { PsnRateLimitError } from './psn.errors';
import { mapPlaytimes, mapTitle, mapTrophies, parseExternalGameId, secureUrl } from './psn.mapper';

/** Implementacion de `GamingPlatformAdapter` para PlayStation. */
@Injectable()
export class PlaystationAdapter implements GamingPlatformAdapter {
  readonly platformSlug = 'playstation';
  private readonly logger = new Logger(PlaystationAdapter.name);

  constructor(private readonly client: PsnClient) {}

  isConfigured(): boolean {
    return this.client.isConfigured();
  }

  async findAccount(onlineId: string): Promise<PlatformProfile | null> {
    const account = await this.client.findAccount(onlineId);
    if (!account) return null;

    return {
      externalUserId: account.accountId,
      username: account.onlineId,
      avatarUrl: secureUrl(account.avatarUrls?.[0]?.avatarUrl),
      profileUrl: null,
    };
  }

  /** Ademas del perfil trae el "Acerca de mi", donde se pega el codigo de verificacion. */
  async getProfile(accountId: string): Promise<PlatformProfile & { aboutMe: string }> {
    const profile = await this.client.getProfile(accountId);
    const avatar = profile.avatars?.find((entry) => entry.size === 'l') ?? profile.avatars?.[0];

    return {
      externalUserId: accountId,
      username: profile.onlineId,
      avatarUrl: secureUrl(avatar?.url),
      profileUrl: null,
      aboutMe: profile.aboutMe ?? '',
    };
  }

  async getGames(accountId: string): Promise<PlatformGame[]> {
    const titles = await this.client.getTitles(accountId);
    const playtimes = await this.getPlaytimes(accountId);
    return titles.map((title) => mapTitle(title, playtimes));
  }

  /**
   * Las horas son un extra: hay cuentas que las ocultan y muestran los trofeos,
   * asi que si fallan se sigue sin ellas.
   */
  private async getPlaytimes(accountId: string): Promise<Map<string, number>> {
    try {
      const played = await this.client.getPlayedGames(accountId);
      const trophySets = await this.client.getTrophySets(
        accountId,
        played.map((game) => game.titleId),
      );
      return mapPlaytimes(played, trophySets);
    } catch (error) {
      if (!(error instanceof HttpException)) throw error;
      this.logger.warn(`No se pudieron leer las horas de PlayStation: ${error.message}`);
      return new Map();
    }
  }

  async getAchievements(accountId: string, externalGameId: string): Promise<AchievementsResult> {
    const title = parseExternalGameId(externalGameId);
    if (!title) {
      return { kind: 'unavailable', reason: `id de PlayStation invalido: ${externalGameId}` };
    }

    try {
      const { catalog, earned } = await this.client.getTrophies(
        accountId,
        title.npCommunicationId,
        title.npServiceName,
      );
      return { kind: 'ok', achievements: mapTrophies(catalog, earned) };
    } catch (error) {
      if (error instanceof PsnRateLimitError) {
        return { kind: 'rateLimited', reason: error.message };
      }
      if (error instanceof HttpException) {
        return { kind: 'unavailable', reason: error.message };
      }
      throw error;
    }
  }
}
