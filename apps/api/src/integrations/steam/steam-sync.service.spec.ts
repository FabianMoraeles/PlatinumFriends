import { afterAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '@gc/database';
import { GoalsService } from '../../goals/goals.service';
import type { PrismaService } from '../../prisma/prisma.service';
import type { AchievementsResult, PlatformGame } from '../platform-adapter';
import type { SteamAdapter } from './steam.adapter';
import { steamHeaderImage } from './steam.mapper';
import { SteamSyncService } from './steam-sync.service';

/**
 * Prueba de integracion contra Postgres de verdad.
 *
 * El adaptador es falso, asi que no se toca la red, pero todo lo demas es
 * real: es la unica forma de comprobar que los upserts, los contadores y el
 * calculo de completado hacen lo que dicen.
 */

const connectionString =
  process.env.TEST_DATABASE_URL ??
  'postgresql://gamecircle:gamecircle@localhost:5433/gamecircle_test?schema=public';

const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString }) });

/** Adaptador de Steam controlable desde cada prueba. */
class FakeSteamAdapter {
  readonly platformSlug = 'steam';
  games: PlatformGame[] = [];
  achievements = new Map<string, AchievementsResult>();
  achievementCalls: string[] = [];
  searchResults = new Map<string, { appId: number; name: string }>();
  covers = new Map<string, string>();
  coverCalls: string[][] = [];
  borrowed = new Map<string, number>();

  async getGames(): Promise<PlatformGame[]> {
    return this.games;
  }

  async getAchievements(_steamId: string, externalGameId: string): Promise<AchievementsResult> {
    this.achievementCalls.push(externalGameId);
    return this.achievements.get(externalGameId) ?? { kind: 'unsupported' };
  }

  async getGameFacts(): Promise<null> {
    return null;
  }

  async getBorrowedPlaytimes(): Promise<Map<string, number>> {
    return this.borrowed;
  }

  async getCovers(externalGameIds: string[]): Promise<Map<string, string>> {
    this.coverCalls.push(externalGameIds);
    return this.covers;
  }

  async getProfile() {
    return { externalUserId: '1', username: null, avatarUrl: null, profileUrl: null };
  }

  async searchGame(term: string): Promise<{ appId: number; name: string } | null> {
    return this.searchResults.get(term) ?? null;
  }
}

function achievement(id: string, unlocked: boolean, unlockedAt: Date | null = null) {
  return {
    externalAchievementId: id,
    name: `Logro ${id}`,
    description: null,
    iconUrl: null,
    hidden: false,
    unlocked,
    unlockedAt,
  };
}

async function resetDatabase() {
  await prisma.$executeRawUnsafe(
    'TRUNCATE users, games, game_platforms, achievements, activities RESTART IDENTITY CASCADE',
  );
  await prisma.platform.upsert({
    where: { slug: 'steam' },
    update: {},
    create: { slug: 'steam', name: 'Steam', hasIntegration: true },
  });
}

async function createUserWithSteam(steamId = '76561198000000000') {
  const platform = await prisma.platform.findUniqueOrThrow({ where: { slug: 'steam' } });
  const user = await prisma.user.create({
    data: {
      username: `tester_${Math.random().toString(36).slice(2, 8)}`,
      displayName: 'Tester',
      externalAccounts: {
        create: { platformId: platform.id, externalUserId: steamId },
      },
    },
    select: { id: true },
  });

  return user.id;
}

describe('SteamSyncService', () => {
  let adapter: FakeSteamAdapter;
  let service: SteamSyncService;
  let userId: string;

  beforeEach(async () => {
    await resetDatabase();
    userId = await createUserWithSteam();

    adapter = new FakeSteamAdapter();
    const goals = new GoalsService(prisma as unknown as PrismaService);
    service = new SteamSyncService(
      prisma as unknown as PrismaService,
      adapter as unknown as SteamAdapter,
      goals,
    );
  });

  afterAll(async () => {
    await prisma.$disconnect();
  });

  it('importa la biblioteca creando el catalogo', async () => {
    adapter.games = [
      { externalGameId: '1245620', name: 'ELDEN RING', playtimeMinutes: 7320, coverUrl: 'https://cdn/1.jpg', hasAchievements: true },
      { externalGameId: '292030', name: 'The Witcher 3', playtimeMinutes: 4200, coverUrl: null, hasAchievements: true },
    ];
    adapter.achievements.set('1245620', { kind: 'ok', achievements: [achievement('A', true)] });
    adapter.achievements.set('292030', { kind: 'ok', achievements: [achievement('B', false)] });

    const summary = await service.sync(userId);

    expect(summary.gamesImported).toBe(2);
    expect(await prisma.game.count()).toBe(2);
    expect(await prisma.userGame.count({ where: { userId } })).toBe(2);

    const elden = await prisma.game.findFirstOrThrow({ where: { name: 'ELDEN RING' } });
    expect(elden.coverUrl).toBe('https://cdn/1.jpg');
  });

  it('marca como completado el juego con el 100% de logros', async () => {
    const unlockedAt = new Date('2026-05-01T12:00:00.000Z');
    adapter.games = [
      { externalGameId: '1', name: 'Platinado', playtimeMinutes: 600, coverUrl: null, hasAchievements: true },
    ];
    adapter.achievements.set('1', {
      kind: 'ok',
      achievements: [achievement('A', true, unlockedAt), achievement('B', true, unlockedAt)],
    });

    const summary = await service.sync(userId);

    const userGame = await prisma.userGame.findFirstOrThrow({ where: { userId } });
    expect(userGame.completed).toBe(true);
    expect(userGame.completionType).toBe('PLATFORM_100_PERCENT');
    expect(userGame.completionPercentage).toBe(100);
    expect(userGame.achievementsUnlocked).toBe(2);
    expect(userGame.achievementsTotal).toBe(2);
    expect(userGame.completedAt).toEqual(unlockedAt);
    expect(summary.newlyCompleted).toEqual(['Platinado']);
  });

  it('no marca como completado si falta un logro', async () => {
    adapter.games = [
      { externalGameId: '1', name: 'Casi', playtimeMinutes: 600, coverUrl: null, hasAchievements: true },
    ];
    adapter.achievements.set('1', {
      kind: 'ok',
      achievements: [achievement('A', true), achievement('B', false)],
    });

    await service.sync(userId);

    const userGame = await prisma.userGame.findFirstOrThrow({ where: { userId } });
    expect(userGame.completed).toBe(false);
    expect(userGame.completionPercentage).toBe(50);
  });

  it('guarda los logros del usuario uno a uno', async () => {
    adapter.games = [
      { externalGameId: '1', name: 'Juego', playtimeMinutes: 600, coverUrl: null, hasAchievements: true },
    ];
    adapter.achievements.set('1', {
      kind: 'ok',
      achievements: [achievement('A', true), achievement('B', false), achievement('C', true)],
    });

    await service.sync(userId);

    expect(await prisma.achievement.count()).toBe(3);
    expect(await prisma.userAchievement.count({ where: { userId, unlocked: true } })).toBe(2);
  });

  it('deja en cero los juegos que no tienen logros', async () => {
    adapter.games = [
      { externalGameId: '1', name: 'Sin logros', playtimeMinutes: 300, coverUrl: null, hasAchievements: true },
    ];
    adapter.achievements.set('1', { kind: 'unsupported' });

    const summary = await service.sync(userId);

    const userGame = await prisma.userGame.findFirstOrThrow({ where: { userId } });
    expect(userGame.achievementsTotal).toBe(0);
    expect(userGame.completed).toBe(false);
    expect(summary.skipped).toBe(1);
  });

  it('no pide logros de un juego que nunca se ha jugado', async () => {
    adapter.games = [
      { externalGameId: '10', name: 'Nunca jugado', playtimeMinutes: 0, coverUrl: null, hasAchievements: true },
    ];

    await service.sync(userId);

    expect(adapter.achievementCalls).toEqual([]);
    expect(await prisma.userGame.count({ where: { userId } })).toBe(1);
  });

  it('pide logros aunque Steam marque el juego como sin stats visibles', async () => {
    // has_community_visible_stats no es fiable: sobre todo en juegos
    // prestados por Family Sharing, Steam lo reporta en false aunque el
    // juego si tenga logros y el usuario los haya conseguido. La sync no debe
    // fiarse de ese flag y tiene que preguntar igualmente por los logros de
    // cualquier juego con horas jugadas.
    adapter.games = [
      { externalGameId: '20', name: 'Prestado por la familia', playtimeMinutes: 500, coverUrl: null, hasAchievements: false },
    ];
    adapter.achievements.set('20', {
      kind: 'ok',
      achievements: [achievement('A', true), achievement('B', true)],
    });

    const summary = await service.sync(userId);

    expect(adapter.achievementCalls).toEqual(['20']);
    const userGame = await prisma.userGame.findFirstOrThrow({ where: { userId } });
    expect(userGame.completed).toBe(true);
    expect(userGame.achievementsTotal).toBe(2);
    expect(summary.newlyCompleted).toEqual(['Prestado por la familia']);
  });

  it('un juego marcado sin stats que de verdad no las tiene queda en cero igualmente', async () => {
    adapter.games = [
      { externalGameId: '30', name: 'De verdad sin logros', playtimeMinutes: 200, coverUrl: null, hasAchievements: false },
    ];
    adapter.achievements.set('30', { kind: 'unsupported' });

    await service.sync(userId);

    const userGame = await prisma.userGame.findFirstOrThrow({ where: { userId } });
    expect(userGame.achievementsTotal).toBe(0);
    expect(userGame.completed).toBe(false);
  });

  describe('en segundo plano', () => {
    const finished = () =>
      vi.waitFor(() => {
        const progress = service.progress(userId);
        if (progress.status === 'RUNNING') throw new Error('sigue en marcha');
        return progress;
      });

    it('contesta antes de acabar y deja el resultado para quien pregunte', async () => {
      adapter.games = [
        { externalGameId: '10', name: 'Uno', playtimeMinutes: 0, coverUrl: null, hasAchievements: true },
      ];
      expect(service.progress(userId)).toEqual({ status: 'IDLE' });

      expect(await service.start(userId)).toEqual({ status: 'RUNNING' });

      expect(await finished()).toMatchObject({ status: 'DONE', result: { gamesImported: 1 } });
    });

    it('un doble clic no lanza dos', async () => {
      const getGames = vi.spyOn(adapter, 'getGames');

      await Promise.all([service.start(userId), service.start(userId)]);
      await finished();

      expect(getGames).toHaveBeenCalledTimes(1);
    });

    it('si falla lo cuenta y deja volver a intentarlo', async () => {
      const getGames = vi.spyOn(adapter, 'getGames').mockRejectedValueOnce(new Error('detalle interno'));
      await service.start(userId);

      expect(await finished()).toEqual({
        status: 'FAILED',
        message: 'La sincronizacion fallo. Intentalo otra vez en un rato.',
      });

      getGames.mockResolvedValue([]);
      await service.start(userId);
      expect(await finished()).toMatchObject({ status: 'DONE' });
    });

    it('sin cuenta vinculada se niega en el momento', async () => {
      await prisma.externalAccount.deleteMany({ where: { userId } });

      await expect(service.start(userId)).rejects.toThrow('No hay ninguna cuenta');
      expect(service.progress(userId)).toEqual({ status: 'IDLE' });
    });

    it('al arrancar da por cortada la que se quedo a medias', async () => {
      await prisma.externalAccount.updateMany({ data: { lastSyncStatus: 'RUNNING' } });

      await service.onModuleInit();

      const account = await prisma.externalAccount.findFirstOrThrow({ where: { userId } });
      expect(account.lastSyncStatus).toBe('FAILED');
      expect(account.lastSyncError).toContain('se corto a medias');
    });
  });

  describe('portadas', () => {
    beforeEach(() => {
      adapter.games = [
        { externalGameId: '1', name: 'Nuevo', playtimeMinutes: 0, coverUrl: steamHeaderImage(1), hasAchievements: true },
      ];
    });
    const cover = async () => (await prisma.game.findFirstOrThrow()).coverUrl;

    it('cambia la supuesta por la de la tienda y no vuelve a preguntar', async () => {
      adapter.covers.set('1', 'https://tienda/hash/header.jpg');

      await service.sync(userId);
      await service.sync(userId);

      expect(await cover()).toBe('https://tienda/hash/header.jpg');
      expect(adapter.coverCalls).toEqual([['1']]);
    });

    it('si la tienda no la tiene conserva la supuesta', async () => {
      await service.sync(userId);

      expect(await cover()).toBe(steamHeaderImage(1));
    });

    it('un fallo de la tienda no tumba la sincronizacion', async () => {
      adapter.getCovers = async () => {
        throw new Error('tienda caida');
      };

      expect((await service.sync(userId)).status).toBe('OK');
    });
  });

  describe('sincronizacion incremental', () => {
    it('se salta los juegos cuyas horas no cambiaron', async () => {
      adapter.games = [
        { externalGameId: '1', name: 'Juego', playtimeMinutes: 600, coverUrl: null, hasAchievements: true },
      ];
      adapter.achievements.set('1', { kind: 'ok', achievements: [achievement('A', false)] });

      await service.sync(userId);
      expect(adapter.achievementCalls).toEqual(['1']);

      adapter.achievementCalls = [];
      await service.sync(userId);

      expect(adapter.achievementCalls).toEqual([]);
    });

    it('vuelve a pedirlos si el usuario siguio jugando', async () => {
      adapter.games = [
        { externalGameId: '1', name: 'Juego', playtimeMinutes: 600, coverUrl: null, hasAchievements: true },
      ];
      adapter.achievements.set('1', { kind: 'ok', achievements: [achievement('A', false)] });
      await service.sync(userId);

      adapter.achievementCalls = [];
      adapter.games[0].playtimeMinutes = 900;
      adapter.achievements.set('1', { kind: 'ok', achievements: [achievement('A', true)] });

      const summary = await service.sync(userId);

      expect(adapter.achievementCalls).toEqual(['1']);
      expect(summary.gamesUpdated).toBe(1);
      const userGame = await prisma.userGame.findFirstOrThrow({ where: { userId } });
      expect(userGame.playtimeMinutes).toBe(900);
      expect(userGame.completed).toBe(true);
    });

    it('resincronizar no duplica juegos ni logros', async () => {
      adapter.games = [
        { externalGameId: '1', name: 'Juego', playtimeMinutes: 600, coverUrl: null, hasAchievements: true },
      ];
      adapter.achievements.set('1', { kind: 'ok', achievements: [achievement('A', true)] });

      await service.sync(userId);
      adapter.games[0].playtimeMinutes = 700;
      await service.sync(userId);

      expect(await prisma.game.count()).toBe(1);
      expect(await prisma.userGame.count({ where: { userId } })).toBe(1);
      expect(await prisma.achievement.count()).toBe(1);
      expect(await prisma.userAchievement.count({ where: { userId } })).toBe(1);
    });
  });

  it('registra la actividad solo la primera vez que se completa', async () => {
    adapter.games = [
      { externalGameId: '1', name: 'Platinado', playtimeMinutes: 600, coverUrl: null, hasAchievements: true },
    ];
    adapter.achievements.set('1', { kind: 'ok', achievements: [achievement('A', true)] });

    await service.sync(userId);
    adapter.games[0].playtimeMinutes = 700;
    const second = await service.sync(userId);

    const events = await prisma.activity.findMany({ where: { userId, type: 'GAME_COMPLETED' } });
    expect(events).toHaveLength(1);
    expect(second.newlyCompleted).toEqual([]);
  });

  it('cierra la meta del juego al llegar al 100%', async () => {
    adapter.games = [
      { externalGameId: '1', name: 'Con meta', playtimeMinutes: 600, coverUrl: null, hasAchievements: true },
    ];
    adapter.achievements.set('1', {
      kind: 'ok',
      achievements: [achievement('A', true), achievement('B', false)],
    });
    await service.sync(userId);

    const userGame = await prisma.userGame.findFirstOrThrow({ where: { userId } });
    await prisma.goal.create({ data: { userId, userGameId: userGame.id, status: 'IN_PROGRESS' } });

    adapter.games[0].playtimeMinutes = 800;
    adapter.achievements.set('1', {
      kind: 'ok',
      achievements: [achievement('A', true), achievement('B', true)],
    });
    await service.sync(userId);

    const goal = await prisma.goal.findFirstOrThrow({ where: { userId } });
    expect(goal.status).toBe('COMPLETED');
    expect(goal.completedAt).not.toBeNull();
    expect(
      await prisma.activity.count({ where: { userId, type: 'GOAL_COMPLETED' } }),
    ).toBe(1);
  });

  it('un fallo puntual de Steam no tumba la sincronizacion entera', async () => {
    adapter.games = [
      { externalGameId: '1', name: 'Bien', playtimeMinutes: 100, coverUrl: null, hasAchievements: true },
      { externalGameId: '2', name: 'Falla', playtimeMinutes: 100, coverUrl: null, hasAchievements: true },
    ];
    adapter.achievements.set('1', { kind: 'ok', achievements: [achievement('A', true)] });
    adapter.achievements.set('2', { kind: 'unavailable', reason: 'perfil privado' });

    const summary = await service.sync(userId);

    expect(summary.status).toBe('PARTIAL');
    expect(summary.failures).toBe(1);
    expect(summary.achievementsChecked).toBe(1);
    // El juego que si funciono quedo guardado.
    const ok = await prisma.userGame.findFirstOrThrow({
      where: { userId, game: { name: 'Bien' } },
    });
    expect(ok.completed).toBe(true);
  });

  it('deja constancia del estado de la ultima sincronizacion', async () => {
    adapter.games = [];

    await service.sync(userId);

    const account = await prisma.externalAccount.findFirstOrThrow({ where: { userId } });
    expect(account.lastSyncStatus).toBe('OK');
    expect(account.lastSyncAt).not.toBeNull();
    expect(account.lastSyncError).toBeNull();
  });

  it('guarda el error cuando Steam falla del todo', async () => {
    adapter.getGames = async () => {
      throw new Error('Steam no devolvio la biblioteca');
    };

    await expect(service.sync(userId)).rejects.toThrow('Steam no devolvio la biblioteca');

    const account = await prisma.externalAccount.findFirstOrThrow({ where: { userId } });
    expect(account.lastSyncStatus).toBe('FAILED');
    expect(account.lastSyncError).toContain('Steam no devolvio la biblioteca');
  });

  it('no sincroniza si no hay cuenta vinculada', async () => {
    const orphan = await prisma.user.create({
      data: { username: 'sin_steam', displayName: 'Sin Steam' },
      select: { id: true },
    });

    await expect(service.sync(orphan.id)).rejects.toThrow('No hay ninguna cuenta de Steam vinculada');
  });

  describe('anadir un juego por appId (prestamos que GetOwnedGames no trae)', () => {
    it('trae los logros reales aunque el juego no este en la biblioteca', async () => {
      adapter.games = [];
      adapter.achievements.set('1903340', {
        kind: 'ok',
        gameName: 'Clair Obscur: Expedition 33',
        achievements: [achievement('A', true), achievement('B', true)],
      });

      const result = await service.trackAdditionalGame(userId, '1903340');

      expect(result.name).toBe('Clair Obscur: Expedition 33');
      const userGame = await prisma.userGame.findUniqueOrThrow({
        where: { id: result.userGameId },
        include: { game: true },
      });
      expect(userGame.game.name).toBe('Clair Obscur: Expedition 33');
      expect(userGame.completed).toBe(true);
      expect(userGame.achievementsTotal).toBe(2);
      expect(userGame.source).toBe('STEAM_API');
    });

    it('trae sus horas al anadirlo y las actualiza en cada sincronizacion', async () => {
      adapter.achievements.set('1245620', { kind: 'ok', achievements: [achievement('A', true)] });
      const minutes = async () => (await prisma.userGame.findFirstOrThrow()).playtimeMinutes;

      adapter.borrowed.set('1245620', 100);
      await service.trackAdditionalGame(userId, '1245620');
      expect(await minutes()).toBe(100);

      adapter.borrowed.set('1245620', 160);
      await service.sync(userId);
      expect(await minutes()).toBe(160);

      // Sin datos de Steam se conservan las ultimas.
      adapter.borrowed.clear();
      await service.sync(userId);
      expect(await minutes()).toBe(160);
    });

    it('acepta el enlace de la tienda ademas del appId suelto', async () => {
      adapter.achievements.set('409710', {
        kind: 'ok',
        gameName: 'BioShock Remastered',
        achievements: [achievement('A', false)],
      });

      const result = await service.trackAdditionalGame(
        userId,
        'https://store.steampowered.com/app/409710/BioShock_Remastered/',
      );

      expect(result.name).toBe('BioShock Remastered');
    });

    it('busca el juego por nombre si no es un appId ni un enlace', async () => {
      adapter.searchResults.set('expedition 33', { appId: 1903340, name: 'Clair Obscur: Expedition 33' });
      adapter.achievements.set('1903340', {
        kind: 'ok',
        gameName: 'Clair Obscur: Expedition 33',
        achievements: [achievement('A', true)],
      });

      const result = await service.trackAdditionalGame(userId, 'expedition 33');

      expect(result.name).toBe('Clair Obscur: Expedition 33');
    });

    it('rechaza un nombre que no encuentra en la tienda de Steam', async () => {
      await expect(service.trackAdditionalGame(userId, 'juego que no existe')).rejects.toThrow(
        'No encontramos "juego que no existe" en la tienda de Steam',
      );
    });

    it('rechaza un juego que Steam no confirma para esa cuenta', async () => {
      adapter.achievements.set('1', { kind: 'unavailable', reason: 'Profile is not public' });

      await expect(service.trackAdditionalGame(userId, '1')).rejects.toThrow('Profile is not public');
    });

    it('no deja anadir dos veces el mismo juego', async () => {
      adapter.achievements.set('1903340', {
        kind: 'ok',
        gameName: 'Clair Obscur: Expedition 33',
        achievements: [achievement('A', true)],
      });
      await service.trackAdditionalGame(userId, '1903340');

      await expect(service.trackAdditionalGame(userId, '1903340')).rejects.toThrow(
        'Ese juego ya esta en tu perfil',
      );
    });

    it('lo vuelve a revisar en la siguiente sincronizacion aunque no aparezca en la biblioteca', async () => {
      adapter.achievements.set('1903340', {
        kind: 'ok',
        gameName: 'Clair Obscur: Expedition 33',
        achievements: [achievement('A', true)],
      });
      const tracked = await service.trackAdditionalGame(userId, '1903340');

      // El sync normal no trae este juego (sigue sin aparecer en GetOwnedGames)
      // pero como no hay horas con las que comparar, se revisa igual.
      adapter.games = [];
      adapter.achievementCalls = [];
      adapter.achievements.set('1903340', {
        kind: 'ok',
        gameName: 'Clair Obscur: Expedition 33',
        achievements: [achievement('A', true), achievement('B', true)],
      });

      const summary = await service.sync(userId);

      expect(adapter.achievementCalls).toEqual(['1903340']);
      const userGame = await prisma.userGame.findUniqueOrThrow({ where: { id: tracked.userGameId } });
      expect(userGame.achievementsTotal).toBe(2);
      expect(summary.achievementsChecked).toBe(1);
    });

    it('deja de revisarlo aparte si el juego vuelve a aparecer en la biblioteca', async () => {
      adapter.achievements.set('1903340', {
        kind: 'ok',
        gameName: 'Clair Obscur: Expedition 33',
        achievements: [achievement('A', true)],
      });
      const tracked = await service.trackAdditionalGame(userId, '1903340');

      adapter.games = [
        { externalGameId: '1903340', name: 'Clair Obscur: Expedition 33', playtimeMinutes: 300, coverUrl: null, hasAchievements: true },
      ];
      adapter.achievementCalls = [];

      await service.sync(userId);

      // Ahora lo trae normal (con horas), no por el camino de "extra".
      expect(adapter.achievementCalls).toEqual(['1903340']);
      const userGame = await prisma.userGame.findUniqueOrThrow({ where: { id: tracked.userGameId } });
      expect(userGame.playtimeMinutes).toBe(300);
    });
  });
});
