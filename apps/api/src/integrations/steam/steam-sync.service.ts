import { BadRequestException, Injectable } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { GoalsService } from '../../goals/goals.service';
import { PlatformSyncService, type SyncCandidate, type SyncSummary } from '../platform-sync.service';
import { SteamAdapter } from './steam.adapter';
import { GUESSED_COVER_PREFIX, parseSteamAppId, steamHeaderImage } from './steam.mapper';

export interface TrackedGameResult {
  userGameId: string;
  name: string;
}

/** Juegos por peticion a la tienda: la lista viaja en la URL. */
const COVERS_PER_REQUEST = 50;

@Injectable()
export class SteamSyncService extends PlatformSyncService {
  constructor(
    prisma: PrismaService,
    private readonly adapter: SteamAdapter,
    goals: GoalsService,
  ) {
    super(prisma, adapter, goals, {
      platformName: 'Steam',
      dataSource: 'STEAM_API',
      gameProvider: 'STEAM',
    });
  }

  override async sync(userId: string): Promise<SyncSummary> {
    const summary = await super.sync(userId);
    await this.confirmCovers();
    return summary;
  }

  /**
   * Cambia las portadas supuestas del catalogo por las que da la tienda. Solo
   * mira las que siguen sin confirmar, asi que tras la primera vez son pocas.
   * Es un adorno: si falla, se queda para la proxima sincronizacion.
   */
  async confirmCovers(): Promise<void> {
    try {
      const platform = await this.requirePlatform();
      const guessed = await this.prisma.gamePlatform.findMany({
        where: {
          platformId: platform.id,
          externalGameId: { not: null },
          game: { coverUrl: { startsWith: GUESSED_COVER_PREFIX } },
        },
        select: { gameId: true, externalGameId: true },
      });

      for (let i = 0; i < guessed.length; i += COVERS_PER_REQUEST) {
        const batch = guessed.slice(i, i + COVERS_PER_REQUEST);
        const covers = await this.adapter.getCovers(
          batch.flatMap((entry) => entry.externalGameId ?? []),
        );

        await this.prisma.$transaction(
          batch.flatMap(({ gameId, externalGameId }) => {
            const coverUrl = covers.get(externalGameId ?? '');
            return coverUrl
              ? [this.prisma.game.update({ where: { id: gameId }, data: { coverUrl } })]
              : [];
          }),
        );
      }
    } catch (error) {
      this.logger.warn(`No se pudieron confirmar las portadas de Steam: ${String(error)}`);
    }
  }

  /**
   * Anade un juego de Steam por appId, enlace de la tienda o nombre, aunque no
   * salga en GetOwnedGames.
   *
   * Pasa con los prestamos de Family Sharing: Steam no siempre los incluye en
   * la biblioteca que devuelve la API, pero GetPlayerAchievements si funciona
   * igual para ellos porque solo comprueba acceso al juego puntual, no si
   * aparece en el listado. Por eso este camino no es un "juego manual" sin
   * datos: trae los logros reales, igual que un juego sincronizado normal, y
   * `persistLibrary` lo sigue revisando en cada sync porque no siempre hay horas
   * de Steam con las que comparar.
   */
  async trackAdditionalGame(userId: string, input: string): Promise<TrackedGameResult> {
    const appId = await this.resolveAppId(input);

    const account = await this.requireConnectedAccount(userId);
    const platform = await this.requirePlatform();
    const externalGameId = String(appId);

    const alreadyTracked = await this.prisma.userGame.findFirst({
      where: {
        userId,
        platformId: platform.id,
        game: { platforms: { some: { platformId: platform.id, externalGameId } } },
      },
      select: { id: true },
    });
    if (alreadyTracked) {
      throw new BadRequestException('Ese juego ya esta en tu perfil');
    }

    const result = await this.adapter.getAchievements(account.externalUserId, externalGameId);
    if (result.kind === 'unavailable' || result.kind === 'rateLimited') {
      throw new BadRequestException(`Steam no confirmo el juego: ${result.reason}`);
    }

    const borrowed = await this.adapter.getBorrowedPlaytimes(account.externalUserId);
    const playtimeMinutes = borrowed.get(externalGameId) ?? 0;
    const name =
      (result.kind === 'ok' ? result.gameName : null) ??
      (await this.adapter.getGameFacts(appId))?.name ??
      `Steam app ${appId}`;

    const gamePlatform = await this.upsertCatalogEntry(platform.id, {
      externalGameId,
      name,
      playtimeMinutes,
      coverUrl: steamHeaderImage(appId),
      hasAchievements: result.kind === 'ok',
    });

    const userGame = await this.prisma.userGame.create({
      data: { userId, gameId: gamePlatform.gameId, platformId: platform.id, playtimeMinutes, source: 'STEAM_API' },
      select: { id: true },
    });

    if (result.kind === 'ok') {
      await this.persistAchievements(userId, platform.slug, userGame.id, playtimeMinutes, result.achievements);
    } else {
      await this.prisma.userGame.update({
        where: { id: userGame.id },
        data: { achievementsTotal: 0, achievementsUnlocked: 0, syncedPlaytime: playtimeMinutes, lastSyncAt: new Date() },
      });
    }

    await this.confirmCovers();
    return { userGameId: userGame.id, name };
  }

  /** appId suelto, enlace de la tienda, o si no un nombre a buscar. */
  private async resolveAppId(input: string): Promise<number> {
    const parsed = parseSteamAppId(input);
    if (parsed !== null) {
      return parsed;
    }

    const match = await this.adapter.searchGame(input);
    if (!match) {
      throw new BadRequestException(`No encontramos "${input}" en la tienda de Steam`);
    }

    return match.appId;
  }

  protected override async findExtraTrackedCandidates(
    userId: string,
    platformId: string,
    seenExternalIds: Set<string>,
  ): Promise<SyncCandidate[]> {
    const rows = await this.prisma.userGame.findMany({
      where: { userId, platformId, source: 'STEAM_API' },
      select: {
        id: true,
        playtimeMinutes: true,
        game: { select: { platforms: { where: { platformId }, select: { externalGameId: true }, take: 1 } } },
      },
    });

    const extra: SyncCandidate[] = [];
    for (const row of rows) {
      const externalGameId = row.game.platforms[0]?.externalGameId;
      if (externalGameId && !seenExternalIds.has(externalGameId)) {
        extra.push({ userGameId: row.id, externalGameId, playtime: row.playtimeMinutes });
      }
    }
    return this.fillBorrowedPlaytimes(userId, extra);
  }

  /** Pone las horas de los juegos prestados, si Steam las da para esta cuenta. */
  private async fillBorrowedPlaytimes(
    userId: string,
    candidates: SyncCandidate[],
  ): Promise<SyncCandidate[]> {
    if (candidates.length === 0) return candidates;

    const account = await this.requireConnectedAccount(userId);
    const borrowed = await this.adapter.getBorrowedPlaytimes(account.externalUserId);

    return Promise.all(
      candidates.map(async (candidate) => {
        const playtime = borrowed.get(candidate.externalGameId);
        if (playtime === undefined || playtime === candidate.playtime) return candidate;

        await this.prisma.userGame.update({
          where: { id: candidate.userGameId },
          data: { playtimeMinutes: playtime },
        });
        return { ...candidate, playtime };
      }),
    );
  }
}
