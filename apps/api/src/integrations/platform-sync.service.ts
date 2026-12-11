import { BadRequestException, HttpException, Logger, type OnModuleInit } from '@nestjs/common';
import { ActivityType, SyncStatus, type DataSource, type GameProvider } from '@gc/database';
import type { PlatformSyncResult, SyncProgress } from '@gc/types';
import type { PrismaService } from '../prisma/prisma.service';
import type { GoalsService } from '../goals/goals.service';
import { completionFromAchievements, type AchievementTally } from '../user-games/completion';
import { slugifyGameName } from '../games/game-slug';
import type { GamingPlatformAdapter, PlatformAchievement, PlatformGame } from './platform-adapter';

export interface SyncSummary {
  status: SyncStatus;
  gamesImported: number;
  gamesUpdated: number;
  achievementsChecked: number;
  newlyCompleted: string[];
  skipped: number;
  failures: number;
  /** Juegos que no dio tiempo a revisar por el limite de peticiones. */
  pending: number;
  startedAt: Date;
  finishedAt: Date;
}

export interface SyncCandidate {
  userGameId: string;
  externalGameId: string;
  playtime: number | null;
}

/** Lo unico que distingue a una plataforma de otra al guardar sus datos. */
export interface SyncPlatformConfig {
  platformName: string;
  dataSource: DataSource;
  gameProvider: GameProvider;
}

/** Cuantos juegos se piden a la vez para no disparar el rate limit. */
const ACHIEVEMENT_CONCURRENCY = 4;

/** Pausa entre tandas: ademas del reintento por peticion, evita que rafagas
 * seguidas de tandas disparen el bloqueo de la plataforma desde el principio. */
const BATCH_DELAY_MS = 300;

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/**
 * Sincronizacion comun a todas las plataformas: pide los datos a un adaptador
 * y los guarda. No sabe si detras esta Steam o PlayStation.
 */
export abstract class PlatformSyncService implements OnModuleInit {
  protected readonly logger: Logger;
  /** Ultima sincronizacion lanzada por cada usuario. */
  private readonly jobs = new Map<string, SyncProgress>();

  protected constructor(
    protected readonly prisma: PrismaService,
    private readonly platformAdapter: GamingPlatformAdapter,
    private readonly goals: GoalsService,
    private readonly config: SyncPlatformConfig,
  ) {
    this.logger = new Logger(new.target.name);
  }

  /**
   * Lo que figure en marcha al arrancar se quedo a medias cuando se paro el
   * servidor. Sin esto saldria "En curso" para siempre.
   */
  async onModuleInit(): Promise<void> {
    await this.prisma.externalAccount.updateMany({
      where: {
        platform: { slug: this.platformAdapter.platformSlug },
        lastSyncStatus: SyncStatus.RUNNING,
      },
      data: {
        lastSyncStatus: SyncStatus.FAILED,
        lastSyncError:
          'La sincronizacion se corto a medias. Vuelve a lanzarla y seguira donde se quedo.',
      },
    });
  }

  /**
   * Lanza la sincronizacion sin esperar a que acabe: con una biblioteca grande
   * son minutos, mas de lo que aguanta una peticion web. Si ya hay una en
   * marcha no se lanza otra.
   */
  async start(userId: string): Promise<SyncProgress> {
    const running: SyncProgress = { status: 'RUNNING' };
    if (this.jobs.get(userId)?.status === 'RUNNING') return running;

    // Se apunta antes de consultar nada, para que un doble clic no lance dos.
    this.jobs.set(userId, running);
    try {
      const account = await this.requireConnectedAccount(userId);
      await this.markRunning(account.id);
    } catch (error) {
      this.jobs.delete(userId);
      throw error;
    }

    void this.sync(userId).then(
      (summary) => this.jobs.set(userId, { status: 'DONE', result: toSyncResult(summary) }),
      (error: unknown) => {
        this.logger.error(`La sincronizacion de ${userId} fallo: ${String(error)}`);
        this.jobs.set(userId, {
          status: 'FAILED',
          message:
            error instanceof HttpException
              ? error.message
              : 'La sincronizacion fallo. Intentalo otra vez en un rato.',
        });
      },
    );

    return running;
  }

  progress(userId: string): SyncProgress {
    return this.jobs.get(userId) ?? { status: 'IDLE' };
  }

  /**
   * Trae la biblioteca y los logros de la plataforma y los persiste.
   *
   * Es incremental: solo pide los logros de los juegos que cambiaron desde
   * la ultima vez. Una biblioteca de 300 juegos son 300 peticiones la
   * primera vez y un punado las siguientes.
   */
  async sync(userId: string): Promise<SyncSummary> {
    const startedAt = new Date();
    const account = await this.requireConnectedAccount(userId);
    const platform = await this.requirePlatform();

    await this.markRunning(account.id);

    try {
      const games = await this.platformAdapter.getGames(account.externalUserId);
      const { imported, updated, candidates } = await this.persistLibrary(userId, platform.id, games);

      const achievementResult = await this.syncAchievements(
        userId,
        account.externalUserId,
        platform.slug,
        candidates,
      );

      const status =
        achievementResult.failures > 0 || achievementResult.pending > 0
          ? SyncStatus.PARTIAL
          : SyncStatus.OK;

      const finishedAt = new Date();
      await this.prisma.externalAccount.update({
        where: { id: account.id },
        data: { lastSyncAt: finishedAt, lastSyncStatus: status, lastSyncError: null },
      });

      this.logger.log(
        `${this.config.platformName} sync de ${userId}: ${imported} nuevos, ${updated} actualizados, ` +
          `${achievementResult.checked} con logros revisados, ${achievementResult.failures} fallos, ` +
          `${achievementResult.pending} pendientes`,
      );

      return {
        status,
        gamesImported: imported,
        gamesUpdated: updated,
        achievementsChecked: achievementResult.checked,
        newlyCompleted: achievementResult.newlyCompleted,
        skipped: achievementResult.skipped,
        failures: achievementResult.failures,
        pending: achievementResult.pending,
        startedAt,
        finishedAt,
      };
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Fallo desconocido';
      await this.prisma.externalAccount.update({
        where: { id: account.id },
        data: {
          lastSyncAt: new Date(),
          lastSyncStatus: SyncStatus.FAILED,
          lastSyncError: message.slice(0, 500),
        },
      });
      throw error;
    }
  }

  // -------------------------------------------------------------------------
  // Biblioteca
  // -------------------------------------------------------------------------

  /**
   * Crea o actualiza el catalogo y los UserGame. Devuelve los juegos que hay
   * que revisar en busca de logros nuevos.
   */
  private async persistLibrary(userId: string, platformId: string, games: PlatformGame[]) {
    let imported = 0;
    let updated = 0;
    const candidates: SyncCandidate[] = [];
    const seenExternalIds = new Set<string>();

    for (const game of games) {
      seenExternalIds.add(game.externalGameId);
      const gamePlatform = await this.upsertCatalogEntry(platformId, game);

      const existing = await this.prisma.userGame.findUnique({
        where: {
          userId_gameId_platformId: { userId, gameId: gamePlatform.gameId, platformId },
        },
        select: {
          id: true,
          playtimeMinutes: true,
          syncedPlaytime: true,
          lastSyncAt: true,
          achievementsUnlocked: true,
          achievementsTotal: true,
        },
      });

      let userGameId: string;

      if (existing) {
        userGameId = existing.id;
        // Null es "la plataforma no da horas": no se pisan las que haya puesto
        // el usuario a mano.
        const playtimeChanged =
          game.playtimeMinutes !== null && existing.playtimeMinutes !== game.playtimeMinutes;
        if (playtimeChanged) {
          await this.prisma.userGame.update({
            where: { id: existing.id },
            data: { playtimeMinutes: game.playtimeMinutes ?? undefined },
          });
        }
        if (playtimeChanged || tallyChanged(game, existing)) {
          updated += 1;
        }
      } else {
        const created = await this.prisma.userGame.create({
          data: {
            userId,
            gameId: gamePlatform.gameId,
            platformId,
            playtimeMinutes: game.playtimeMinutes ?? 0,
            source: this.config.dataSource,
          },
          select: { id: true },
        });
        userGameId = created.id;
        imported += 1;
      }

      // Solo merece la pena mirar los logros de lo que se ha jugado, y solo si
      // las horas cambiaron desde la ultima revision: ahi es donde esta el
      // ahorro que convierte 300 peticiones en un punado.
      //
      // No filtramos por game.hasAchievements (has_community_visible_stats):
      // ese flag de la lista de biblioteca no es fiable, sobre todo en juegos
      // prestados por Family Sharing, que a veces lo reportan en false aunque
      // el juego si tenga logros y el usuario los haya conseguido. La fuente
      // de verdad es la respuesta de GetPlayerAchievements, que el adaptador
      // ya distingue como "unsupported" cuando el juego de verdad no expone
      // logros.
      //
      // Si la plataforma ya cuenta los logros en el listado (PlayStation), eso
      // es mejor senal que las horas: solo se revisa si la cuenta no cuadra.
      const alreadyChecked = existing?.lastSyncAt != null;
      const unchanged = game.tally
        ? existing != null && !tallyChanged(game, existing)
        : existing?.syncedPlaytime === game.playtimeMinutes;
      const worthChecking = game.tally ? game.tally.total > 0 : (game.playtimeMinutes ?? 0) > 0;

      if (worthChecking && !(alreadyChecked && unchanged)) {
        candidates.push({
          userGameId,
          externalGameId: game.externalGameId,
          playtime: game.playtimeMinutes,
        });
      }
    }

    // Juegos anadidos a mano por appId porque GetOwnedGames no los trae (tipico
    // de prestamos de Family Sharing que Steam no siempre refleja ahi, aunque
    // GetPlayerAchievements si funcione para ellos). No hay horas de Steam con
    // las que comparar, asi que se revisan en cada sincronizacion.
    const extraTracked = await this.findExtraTrackedCandidates(userId, platformId, seenExternalIds);
    candidates.push(...extraTracked);

    return { imported, updated, candidates };
  }

  /** Juegos a revisar que no salen en la biblioteca. Por defecto, ninguno. */
  protected async findExtraTrackedCandidates(
    _userId: string,
    _platformId: string,
    _seenExternalIds: Set<string>,
  ): Promise<SyncCandidate[]> {
    return [];
  }

  /**
   * Catalogo propio construido progresivamente, como plantea la seccion 13:
   * el `Game` es canonico y la plataforma solo aporta una de sus asociaciones.
   */
  protected async upsertCatalogEntry(platformId: string, game: PlatformGame) {
    const existing = await this.prisma.gamePlatform.findUnique({
      where: {
        platformId_externalGameId: { platformId, externalGameId: game.externalGameId },
      },
      select: { id: true, gameId: true },
    });

    if (existing) {
      return existing;
    }

    const adopted = await this.adoptManualEntry(platformId, game);
    if (adopted) {
      return adopted;
    }

    const created = await this.prisma.game.create({
      data: {
        slug: await this.uniqueSlug(game.name, game.externalGameId),
        name: game.name,
        coverUrl: game.coverUrl,
        platforms: { create: { platformId, externalGameId: game.externalGameId } },
        mappings: { create: { provider: this.config.gameProvider, externalId: game.externalGameId } },
      },
      select: { id: true, platforms: { select: { id: true, gameId: true } } },
    });

    return created.platforms[0];
  }

  /**
   * Si alguien ya habia registrado a mano ese juego en esta plataforma, se
   * aprovecha su ficha. Si no, al vincular la cuenta saldria duplicado.
   */
  private async adoptManualEntry(platformId: string, game: PlatformGame) {
    const slug = slugifyGameName(game.name);
    // Nombres sin caracteres latinos caen todos en el mismo slug generico.
    if (slug === slugifyGameName('')) return null;

    const manual = await this.prisma.gamePlatform.findMany({
      where: { platformId, externalGameId: null },
      select: { id: true, gameId: true, game: { select: { name: true, coverUrl: true } } },
    });

    const match = manual.find((entry) => slugifyGameName(entry.game.name) === slug);
    if (!match) return null;

    await this.prisma.$transaction([
      this.prisma.gamePlatform.update({
        where: { id: match.id },
        data: { externalGameId: game.externalGameId },
      }),
      this.prisma.game.update({
        where: { id: match.gameId },
        data: {
          coverUrl: match.game.coverUrl ?? game.coverUrl,
          mappings: {
            create: { provider: this.config.gameProvider, externalId: game.externalGameId },
          },
        },
      }),
    ]);

    return { id: match.id, gameId: match.gameId };
  }

  private async uniqueSlug(name: string, externalGameId: string): Promise<string> {
    const base = slugifyGameName(name);
    const taken = await this.prisma.game.findUnique({ where: { slug: base }, select: { id: true } });
    return taken ? `${base}-${slugifyGameName(externalGameId)}` : base;
  }

  // -------------------------------------------------------------------------
  // Logros
  // -------------------------------------------------------------------------

  private async syncAchievements(
    userId: string,
    externalUserId: string,
    platformSlug: string,
    candidates: SyncCandidate[],
  ) {
    let checked = 0;
    let failures = 0;
    let skipped = 0;
    let pending = 0;
    const newlyCompleted: string[] = [];

    for (let i = 0; i < candidates.length; i += ACHIEVEMENT_CONCURRENCY) {
      if (i > 0) {
        await sleep(BATCH_DELAY_MS);
      }

      const batch = candidates.slice(i, i + ACHIEVEMENT_CONCURRENCY);

      const results = await Promise.all(
        batch.map(async (candidate) => {
          try {
            const result = await this.platformAdapter.getAchievements(externalUserId, candidate.externalGameId);
            return { candidate, result };
          } catch (error) {
            this.logger.warn(
              `Logros de ${candidate.externalGameId} fallaron: ${String(error)}`,
            );
            return { candidate, result: { kind: 'unavailable' as const, reason: String(error) } };
          }
        }),
      );

      for (const { candidate, result } of results) {
        if (result.kind === 'rateLimited') {
          pending += 1;
          continue;
        }

        if (result.kind === 'unavailable') {
          failures += 1;
          continue;
        }

        if (result.kind === 'unsupported') {
          // Juego sin logros: se anota para no volver a preguntar.
          await this.prisma.userGame.update({
            where: { id: candidate.userGameId },
            data: {
              achievementsTotal: 0,
              achievementsUnlocked: 0,
              syncedPlaytime: candidate.playtime,
              lastSyncAt: new Date(),
            },
          });
          skipped += 1;
          continue;
        }

        const completedNow = await this.persistAchievements(
          userId,
          platformSlug,
          candidate.userGameId,
          candidate.playtime,
          result.achievements,
        );

        checked += 1;
        if (completedNow) {
          newlyCompleted.push(completedNow);
        }
      }

      // Sin cupo no tiene sentido seguir pidiendo. Lo que falta queda sin
      // marcar como revisado, asi que la proxima sincronizacion lo retoma.
      if (pending > 0) {
        pending += Math.max(0, candidates.length - (i + batch.length));
        break;
      }
    }

    return { checked, failures, skipped, pending, newlyCompleted };
  }

  /** Devuelve el nombre del juego si acaba de completarse en esta pasada. */
  protected async persistAchievements(
    userId: string,
    platformSlug: string,
    userGameId: string,
    playtime: number | null,
    achievements: PlatformAchievement[],
  ): Promise<string | null> {
    const userGame = await this.prisma.userGame.findUnique({
      where: { id: userGameId },
      select: {
        id: true,
        gameId: true,
        platformId: true,
        completed: true,
        completedAt: true,
        completionType: true,
        game: { select: { name: true } },
      },
    });

    if (!userGame) return null;

    const gamePlatform = await this.prisma.gamePlatform.findUnique({
      where: { gameId_platformId: { gameId: userGame.gameId, platformId: userGame.platformId } },
      select: { id: true },
    });

    if (!gamePlatform) return null;

    // Catalogo de logros del juego, compartido por todos los usuarios.
    await this.prisma.$transaction(
      achievements.map((achievement) =>
        this.prisma.achievement.upsert({
          where: {
            gamePlatformId_externalAchievementId: {
              gamePlatformId: gamePlatform.id,
              externalAchievementId: achievement.externalAchievementId,
            },
          },
          update: {
            name: achievement.name,
            description: achievement.description,
            // Undefined deja el valor como estaba: no todas las plataformas
            // dan estos datos.
            iconUrl: achievement.iconUrl ?? undefined,
            tier: achievement.tier ?? undefined,
            globalPercentage: achievement.globalPercentage ?? undefined,
          },
          create: {
            gamePlatformId: gamePlatform.id,
            externalAchievementId: achievement.externalAchievementId,
            name: achievement.name,
            description: achievement.description,
            iconUrl: achievement.iconUrl,
            hidden: achievement.hidden,
            tier: achievement.tier,
            globalPercentage: achievement.globalPercentage,
          },
          select: { id: true },
        }),
      ),
    );

    const rows = await this.prisma.achievement.findMany({
      where: { gamePlatformId: gamePlatform.id },
      select: { id: true, externalAchievementId: true },
    });
    const idByExternal = new Map(rows.map((row) => [row.externalAchievementId, row.id]));

    await this.prisma.$transaction(
      achievements.flatMap((achievement) => {
        const achievementId = idByExternal.get(achievement.externalAchievementId);
        if (!achievementId) return [];

        return [
          this.prisma.userAchievement.upsert({
            where: { userId_achievementId: { userId, achievementId } },
            update: { unlocked: achievement.unlocked, unlockedAt: achievement.unlockedAt },
            create: {
              userId,
              achievementId,
              unlocked: achievement.unlocked,
              unlockedAt: achievement.unlockedAt,
              source: this.config.dataSource,
            },
          }),
        ];
      }),
    );

    const unlocked = achievements.filter((achievement) => achievement.unlocked);
    const lastUnlockedAt = unlocked
      .map((achievement) => achievement.unlockedAt)
      .filter((date): date is Date => date !== null)
      .sort((a, b) => b.getTime() - a.getTime())[0];

    const snapshot = completionFromAchievements(
      {
        unlocked: unlocked.length,
        total: achievements.length,
        lastUnlockedAt,
        platinum: platinumOf(achievements),
      },
      platformSlug,
      {
        completed: userGame.completed,
        completedAt: userGame.completedAt,
        completionType: userGame.completionType,
      },
    );

    await this.prisma.userGame.update({
      where: { id: userGame.id },
      data: {
        ...snapshot,
        syncedPlaytime: playtime,
        lastSyncAt: new Date(),
        source: this.config.dataSource,
      },
    });

    const justCompleted = snapshot.completed && !userGame.completed;

    if (justCompleted) {
      await this.prisma.activity.create({
        data: {
          userId,
          type: ActivityType.GAME_COMPLETED,
          entityId: userGame.id,
          metadata: {
            gameName: userGame.game.name,
            platform: platformSlug,
            completionType: snapshot.completionType,
            achievements: snapshot.achievementsTotal,
          },
        },
      });

      await this.goals.completeGoalsForUserGame(userId, userGame.id, userGame.game.name);
    }

    return justCompleted ? userGame.game.name : null;
  }

  // -------------------------------------------------------------------------

  protected async requireConnectedAccount(userId: string) {
    const platform = await this.requirePlatform();
    const account = await this.prisma.externalAccount.findUnique({
      where: { userId_platformId: { userId, platformId: platform.id } },
      select: { id: true, externalUserId: true, isConnected: true },
    });

    if (!account?.isConnected) {
      throw new BadRequestException(`No hay ninguna cuenta de ${this.config.platformName} vinculada`);
    }

    return account;
  }

  protected async requirePlatform() {
    const platform = await this.prisma.platform.findUnique({
      where: { slug: this.platformAdapter.platformSlug },
      select: { id: true, slug: true },
    });

    if (!platform) {
      throw new BadRequestException(
        `Falta la plataforma "${this.platformAdapter.platformSlug}". Ejecuta pnpm db:seed.`,
      );
    }

    return platform;
  }

  private async markRunning(accountId: string) {
    await this.prisma.externalAccount.update({
      where: { id: accountId },
      data: { lastSyncStatus: SyncStatus.RUNNING, lastSyncError: null },
    });
  }
}

/** True si la cuenta de logros del listado no cuadra con la guardada. */
function tallyChanged(
  game: PlatformGame,
  saved: { achievementsUnlocked: number; achievementsTotal: number },
): boolean {
  return (
    game.tally !== undefined &&
    (game.tally.unlocked !== saved.achievementsUnlocked ||
      game.tally.total !== saved.achievementsTotal)
  );
}

/**
 * Undefined si la plataforma no distingue categorias de trofeo; null si las
 * distingue pero este juego no tiene platino.
 */
function platinumOf(achievements: PlatformAchievement[]): AchievementTally['platinum'] {
  if (!achievements.some((achievement) => achievement.tier)) return undefined;

  const platinum = achievements.find((achievement) => achievement.tier === 'PLATINUM');
  return platinum ? { unlocked: platinum.unlocked, unlockedAt: platinum.unlockedAt } : null;
}

function toSyncResult(summary: SyncSummary): PlatformSyncResult {
  return {
    status: summary.status,
    gamesImported: summary.gamesImported,
    gamesUpdated: summary.gamesUpdated,
    achievementsChecked: summary.achievementsChecked,
    newlyCompleted: summary.newlyCompleted,
    skipped: summary.skipped,
    failures: summary.failures,
    pending: summary.pending,
    durationMs: summary.finishedAt.getTime() - summary.startedAt.getTime(),
  };
}
