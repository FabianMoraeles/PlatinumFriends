import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import type { ConfigService } from '@nestjs/config';
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '@gc/database';
import { GoalsService } from '../../goals/goals.service';
import type { PrismaService } from '../../prisma/prisma.service';
import type {
  AchievementsResult,
  PlatformAchievement,
  PlatformGame,
  PlatformTrophyTier,
} from '../platform-adapter';
import type { PlaystationAdapter } from './playstation.adapter';
import { PlaystationService } from './playstation.service';
import { PlaystationSyncService } from './playstation-sync.service';

/** Contra Postgres de verdad; solo es falso el adaptador, que es quien sale a la red. */

const connectionString =
  process.env.TEST_DATABASE_URL ??
  'postgresql://gamecircle:gamecircle@localhost:5433/gamecircle_test?schema=public';

const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString }) });

class FakePlaystationAdapter {
  readonly platformSlug = 'playstation';
  aboutMe = '';
  games: PlatformGame[] = [];
  achievements = new Map<string, AchievementsResult>();
  achievementCalls: string[] = [];

  isConfigured() {
    return true;
  }

  async findAccount(onlineId: string) {
    if (onlineId === 'nadie') return null;
    return { externalUserId: '111', username: onlineId, avatarUrl: null, profileUrl: null };
  }

  async getProfile(accountId: string) {
    return {
      externalUserId: accountId,
      username: 'Platinero',
      avatarUrl: null,
      profileUrl: null,
      aboutMe: this.aboutMe,
    };
  }

  async getGames() {
    return this.games;
  }

  async getAchievements(_accountId: string, externalGameId: string): Promise<AchievementsResult> {
    this.achievementCalls.push(externalGameId);
    return this.achievements.get(externalGameId) ?? { kind: 'unavailable', reason: 'sin datos' };
  }
}

function trophy(id: string, tier: PlatformTrophyTier, unlocked: boolean): PlatformAchievement {
  return {
    externalAchievementId: id,
    name: `Trofeo ${id}`,
    description: null,
    iconUrl: null,
    hidden: false,
    unlocked,
    unlockedAt: unlocked ? new Date('2026-04-01T00:00:00.000Z') : null,
    tier,
    globalPercentage: 10,
  };
}

let adapter: FakePlaystationAdapter;
let service: PlaystationService;
let sync: PlaystationSyncService;

/** Deja el juego en la biblioteca de PSN con esos trofeos. */
function setGame(id: string, name: string, trophies: PlatformAchievement[]) {
  adapter.games = adapter.games.filter((game) => game.externalGameId !== id);
  adapter.games.push({
    externalGameId: id,
    name,
    playtimeMinutes: null,
    coverUrl: 'https://psn/icono.png',
    hasAchievements: true,
    tally: {
      unlocked: trophies.filter((entry) => entry.unlocked).length,
      total: trophies.length,
    },
  });
  adapter.achievements.set(id, { kind: 'ok', achievements: trophies });
}

async function createUser(username: string) {
  const user = await prisma.user.create({
    data: { username, displayName: username },
    select: { id: true },
  });
  return user.id;
}

async function link(userId: string) {
  const challenge = await service.createChallenge(userId, 'Platinero');
  adapter.aboutMe = challenge.code;
  return service.connect(userId, challenge.accountId);
}

beforeEach(async () => {
  await prisma.$executeRawUnsafe(
    'TRUNCATE users, games, game_platforms, achievements, activities RESTART IDENTITY CASCADE',
  );
  await prisma.platform.upsert({
    where: { slug: 'playstation' },
    update: {},
    create: { slug: 'playstation', name: 'PlayStation', usesPlatinum: true, hasIntegration: true },
  });

  adapter = new FakePlaystationAdapter();
  const db = prisma as unknown as PrismaService;
  const psn = adapter as unknown as PlaystationAdapter;
  const config = { getOrThrow: () => 'secreto-de-prueba' } as unknown as ConfigService;
  service = new PlaystationService(db, psn, config);
  sync = new PlaystationSyncService(db, psn, new GoalsService(db));
});

afterAll(async () => {
  await prisma.$disconnect();
});

describe('vincular la cuenta', () => {
  it('vincula cuando el codigo esta en el "Acerca de mi"', async () => {
    const userId = await createUser('ana');
    const { code } = await service.createChallenge(userId, 'Platinero');
    expect(code).toMatch(/^LOGROS-[2-9A-Z]{4}-[2-9A-Z]{4}$/);

    adapter.aboutMe = `Cazador de platinos. ${code.toLowerCase().replaceAll('-', ' ')}`;
    const connection = await service.connect(userId, '111');

    expect(connection).toMatchObject({ connected: true, onlineId: 'Platinero' });
  });

  it('pedir el codigo no vincula nada todavia', async () => {
    const userId = await createUser('ana');
    await service.createChallenge(userId, 'Platinero');

    expect((await service.getConnection(userId)).connected).toBe(false);
  });

  it('sin el codigo no vincula', async () => {
    const userId = await createUser('ana');
    adapter.aboutMe = 'Cazador de platinos';

    await expect(service.connect(userId, '111')).rejects.toThrow('Todavia no vemos el codigo');
    expect(await prisma.externalAccount.count()).toBe(0);
  });

  it('el codigo de una persona no le sirve a otra', async () => {
    const owner = await createUser('ana');
    const intruder = await createUser('beto');
    adapter.aboutMe = (await service.createChallenge(owner, 'Platinero')).code;

    await expect(service.connect(intruder, '111')).rejects.toThrow('Todavia no vemos el codigo');
  });

  it('el codigo de una cuenta no sirve para otra cuenta', async () => {
    const userId = await createUser('ana');
    adapter.aboutMe = (await service.createChallenge(userId, 'Platinero')).code;

    await expect(service.connect(userId, '222')).rejects.toThrow('Todavia no vemos el codigo');
  });

  it('una cuenta solo puede estar en un perfil', async () => {
    await link(await createUser('ana'));

    await expect(link(await createUser('beto'))).rejects.toThrow('ya esta vinculada a otro perfil');
  });

  it('avisa si el ID no existe', async () => {
    const userId = await createUser('ana');

    await expect(service.createChallenge(userId, 'nadie')).rejects.toThrow('No encontramos a "nadie"');
  });

  it('desvincular conserva los juegos importados', async () => {
    const userId = await createUser('ana');
    await link(userId);
    setGame('trophy2:A', 'Astro Bot', [trophy('0', 'BRONZE', true)]);
    await sync.sync(userId);

    expect((await service.unlink(userId)).connected).toBe(false);
    expect(await prisma.userGame.count({ where: { userId } })).toBe(1);
  });
});

describe('sincronizar los trofeos', () => {
  let userId: string;

  beforeEach(async () => {
    userId = await createUser('ana');
    await link(userId);
  });

  const onlyGame = () => prisma.userGame.findFirstOrThrow({ where: { userId } });

  it('importa el juego con sus trofeos, categoria y rareza', async () => {
    setGame('trophy2:A', 'Astro Bot', [trophy('0', 'PLATINUM', false), trophy('1', 'GOLD', true)]);

    const summary = await sync.sync(userId);

    expect(summary).toMatchObject({ status: 'OK', gamesImported: 1, achievementsChecked: 1 });
    expect(await onlyGame()).toMatchObject({
      source: 'PLAYSTATION_API',
      achievementsUnlocked: 1,
      achievementsTotal: 2,
      completed: false,
    });
    const gold = await prisma.achievement.findFirstOrThrow({ where: { externalAchievementId: '1' } });
    expect(gold).toMatchObject({ tier: 'GOLD', globalPercentage: 10 });
  });

  it('el platino cuenta aunque falten los trofeos de un DLC', async () => {
    setGame('trophy2:A', 'Bloodborne', [
      trophy('0', 'PLATINUM', true),
      trophy('1', 'GOLD', true),
      trophy('2', 'SILVER', false),
    ]);

    const summary = await sync.sync(userId);

    expect(summary.newlyCompleted).toEqual(['Bloodborne']);
    const game = await onlyGame();
    expect(game).toMatchObject({ completed: true, completionType: 'PLATINUM' });
    expect(game.completionPercentage).toBeCloseTo(66.67);
  });

  it('un juego sin platino se completa al 100%, pero no es un platino', async () => {
    setGame('trophy:A', 'Juego pequeno', [trophy('0', 'GOLD', true)]);

    await sync.sync(userId);

    expect(await onlyGame()).toMatchObject({
      completed: true,
      completionType: 'PLATFORM_100_PERCENT',
    });
  });

  it('solo vuelve a pedir los juegos con trofeos nuevos', async () => {
    setGame('trophy2:A', 'Uno', [trophy('0', 'GOLD', false)]);
    setGame('trophy2:B', 'Dos', [trophy('0', 'GOLD', false)]);
    await sync.sync(userId);

    adapter.achievementCalls = [];
    setGame('trophy2:B', 'Dos', [trophy('0', 'GOLD', true)]);
    const summary = await sync.sync(userId);

    expect(adapter.achievementCalls).toEqual(['trophy2:B']);
    expect(summary.gamesUpdated).toBe(1);
  });

  it('al acabarse el cupo para, y la siguiente vez retoma lo que falto', async () => {
    for (let i = 0; i < 6; i += 1) {
      setGame(`trophy2:${i}`, `Juego ${i}`, [trophy('0', 'GOLD', true)]);
    }
    adapter.achievements.set('trophy2:1', { kind: 'rateLimited', reason: 'limite' });

    const first = await sync.sync(userId);
    // Cayo uno de la primera tanda de 4, y los 2 de la siguiente ni se piden.
    expect(first).toMatchObject({ status: 'PARTIAL', achievementsChecked: 3, pending: 3 });
    expect(adapter.achievementCalls).toHaveLength(4);

    setGame('trophy2:1', 'Juego 1', [trophy('0', 'GOLD', true)]);
    const second = await sync.sync(userId);
    expect(second).toMatchObject({ status: 'OK', achievementsChecked: 3, pending: 0 });
  });

  it('aprovecha el juego que ya estaba apuntado a mano, con sus horas', async () => {
    const platform = await prisma.platform.findUniqueOrThrow({ where: { slug: 'playstation' } });
    const manual = await prisma.game.create({
      data: { slug: 'elden-ring', name: 'Elden Ring', platforms: { create: { platformId: platform.id } } },
    });
    await prisma.userGame.create({
      data: { userId, gameId: manual.id, platformId: platform.id, playtimeMinutes: 6000 },
    });
    setGame('trophy2:A', 'ELDEN RING™', [trophy('0', 'PLATINUM', true)]);

    await sync.sync(userId);

    expect(await prisma.game.count()).toBe(1);
    expect(await onlyGame()).toMatchObject({
      gameId: manual.id,
      playtimeMinutes: 6000,
      source: 'PLAYSTATION_API',
      completed: true,
    });
  });

  it('las versiones de PS4 y PS5 son dos juegos con dos platinos', async () => {
    setGame('trophy:A', 'Ghost of Tsushima', [trophy('0', 'PLATINUM', true)]);
    setGame('trophy2:B', 'Ghost of Tsushima', [trophy('0', 'PLATINUM', true)]);

    const summary = await sync.sync(userId);

    expect(summary.newlyCompleted).toHaveLength(2);
    expect(await prisma.userGame.count({ where: { userId } })).toBe(2);
  });

  it('si los trofeos pasan a privados guarda el motivo y no borra nada', async () => {
    setGame('trophy2:A', 'Astro Bot', [trophy('0', 'GOLD', true)]);
    await sync.sync(userId);

    adapter.getGames = async () => {
      throw new Error('PlayStation no nos deja ver esos datos');
    };
    await expect(sync.sync(userId)).rejects.toThrow();

    expect(await service.getConnection(userId)).toMatchObject({
      lastSyncStatus: 'FAILED',
      lastSyncError: 'PlayStation no nos deja ver esos datos',
      importedGames: 1,
    });
  });
});
