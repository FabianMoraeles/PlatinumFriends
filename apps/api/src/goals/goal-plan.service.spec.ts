import { afterAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '@gc/database';
import { GamesService } from '../games/games.service';
import type { PrismaService } from '../prisma/prisma.service';
import { UserGamesService } from '../user-games/user-games.service';
import type { GeminiClient } from '../integrations/gemini/gemini.client';
import { GoalPlanService } from './goal-plan.service';
import { GoalsService } from './goals.service';

/**
 * Integracion contra Postgres de verdad, igual que steam-sync.service.spec.ts:
 * lo que importa es que el plan se guarde bien enlazado a Goal/GoalPlanStep,
 * que el enlace por nombre a un logro real funcione, y que regenerar no
 * duplique la meta. Gemini es falso.
 */

const connectionString =
  process.env.TEST_DATABASE_URL ??
  'postgresql://gamecircle:gamecircle@localhost:5433/gamecircle_test?schema=public';

const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString }) });

interface FixtureAchievement {
  name: string;
  description?: string;
  unlocked?: boolean;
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

async function createUserWithGame(achievements: FixtureAchievement[], opts?: { completed?: boolean }) {
  const platform = await prisma.platform.findUniqueOrThrow({ where: { slug: 'steam' } });
  const suffix = Math.random().toString(36).slice(2, 8);

  const user = await prisma.user.create({
    data: { username: `tester_${suffix}`, displayName: 'Tester' },
    select: { id: true },
  });

  const game = await prisma.game.create({
    data: {
      slug: `game-${suffix}`,
      name: 'Sonic Racing: CrossWorlds',
      platforms: { create: { platformId: platform.id, externalGameId: suffix } },
    },
    select: { id: true, platforms: { select: { id: true } } },
  });
  const gamePlatformId = game.platforms[0].id;

  const unlockedCount = achievements.filter((a) => a.unlocked).length;

  const userGame = await prisma.userGame.create({
    data: {
      userId: user.id,
      gameId: game.id,
      platformId: platform.id,
      playtimeMinutes: 300,
      achievementsTotal: achievements.length,
      achievementsUnlocked: unlockedCount,
      completed: opts?.completed ?? false,
    },
    select: { id: true },
  });

  for (const achievement of achievements) {
    const created = await prisma.achievement.create({
      data: {
        gamePlatformId,
        externalAchievementId: achievement.name,
        name: achievement.name,
        description: achievement.description ?? null,
      },
      select: { id: true },
    });

    if (achievement.unlocked) {
      await prisma.userAchievement.create({
        data: { userId: user.id, achievementId: created.id, unlocked: true, unlockedAt: new Date() },
      });
    }
  }

  return { userId: user.id, userGameId: userGame.id };
}

function fakePlanJson(steps: Array<{ title: string; description: string; achievementName?: string }>) {
  return JSON.stringify({ summary: 'Estrategia de prueba', steps });
}

describe('GoalPlanService', () => {
  let gemini: { generateReply: ReturnType<typeof vi.fn> };
  let service: GoalPlanService;

  beforeEach(async () => {
    await resetDatabase();

    gemini = { generateReply: vi.fn() };

    const goalsService = new GoalsService(prisma as unknown as PrismaService);
    const gamesService = new GamesService(prisma as unknown as PrismaService);
    const userGamesService = new UserGamesService(prisma as unknown as PrismaService, gamesService, goalsService);

    service = new GoalPlanService(
      prisma as unknown as PrismaService,
      gemini as unknown as GeminiClient,
      goalsService,
      userGamesService,
    );
  });

  afterAll(async () => {
    await prisma.$disconnect();
  });

  it('genera un plan y lo guarda como meta con pasos ordenados', async () => {
    const { userId, userGameId } = await createUserWithGame([
      { name: 'Ansia de potencia', description: 'Consigue todas las piezas de potencia.' },
      { name: 'Primera vuelta', description: 'Termina una carrera.' },
    ]);

    gemini.generateReply.mockResolvedValue(
      fakePlanJson([
        { title: 'Junta piezas de potencia', description: 'Farmea billetes y compra piezas.', achievementName: 'Ansia de potencia' },
        { title: 'Corre una vez', description: 'Termina cualquier carrera.', achievementName: 'Primera vuelta' },
      ]),
    );

    const goal = await service.generate(userId, userGameId);

    expect(goal.planSummary).toBe('Estrategia de prueba');
    expect(goal.planGeneratedAt).not.toBeNull();
    expect(goal.hasPlan).toBe(true);
    expect(goal.planSteps).toHaveLength(2);
    expect(goal.planSteps[0].title).toBe('Junta piezas de potencia');
    expect(goal.planSteps[0].order).toBe(0);
    expect(goal.planSteps[0].done).toBe(false);
  });

  it('enlaza un paso a su logro real y refleja si ya esta conseguido', async () => {
    const { userId, userGameId } = await createUserWithGame([
      { name: 'Ya lo tengo', description: 'Logro ya conseguido.', unlocked: true },
      { name: 'Me falta', description: 'Logro pendiente.' },
    ]);

    gemini.generateReply.mockResolvedValue(
      fakePlanJson([
        { title: 'Paso A', description: 'desc A', achievementName: 'Ya lo tengo' },
        { title: 'Paso B', description: 'desc B', achievementName: 'Me falta' },
      ]),
    );

    const goal = await service.generate(userId, userGameId);

    const stepA = goal.planSteps.find((step) => step.title === 'Paso A');
    const stepB = goal.planSteps.find((step) => step.title === 'Paso B');
    expect(stepA?.achievementUnlocked).toBe(true);
    expect(stepB?.achievementUnlocked).toBe(false);
  });

  it('rechaza generar un plan para un juego ya completado', async () => {
    const { userId, userGameId } = await createUserWithGame(
      [{ name: 'A', unlocked: true }],
      { completed: true },
    );

    await expect(service.generate(userId, userGameId)).rejects.toThrow('ya esta completado');
    expect(gemini.generateReply).not.toHaveBeenCalled();
  });

  it('rechaza generar un plan si no hay logros pendientes', async () => {
    const { userId, userGameId } = await createUserWithGame([{ name: 'A', unlocked: true }]);

    await expect(service.generate(userId, userGameId)).rejects.toThrow('no tiene logros pendientes');
  });

  it('rechaza generar el plan de un juego que no es del usuario', async () => {
    const { userGameId } = await createUserWithGame([{ name: 'A' }]);
    const other = await prisma.user.create({ data: { username: 'otro', displayName: 'Otro' }, select: { id: true } });

    await expect(service.generate(other.id, userGameId)).rejects.toThrow('no es tuyo');
  });

  it('regenerar el plan reutiliza la misma meta y reemplaza los pasos', async () => {
    const { userId, userGameId } = await createUserWithGame([
      { name: 'Logro 1' },
      { name: 'Logro 2' },
    ]);

    gemini.generateReply.mockResolvedValueOnce(
      fakePlanJson([{ title: 'Version 1', description: 'primera version' }]),
    );
    const first = await service.generate(userId, userGameId);

    gemini.generateReply.mockResolvedValueOnce(
      fakePlanJson([
        { title: 'Version 2 - paso A', description: 'segunda version' },
        { title: 'Version 2 - paso B', description: 'segunda version' },
      ]),
    );
    const second = await service.generate(userId, userGameId);

    expect(second.id).toBe(first.id);
    expect(await prisma.goal.count({ where: { userId, userGameId } })).toBe(1);
    expect(second.planSteps).toHaveLength(2);
    expect(second.planSteps.map((s) => s.title)).toEqual(['Version 2 - paso A', 'Version 2 - paso B']);
  });

  it('marca y desmarca un paso del plan', async () => {
    const { userId, userGameId } = await createUserWithGame([{ name: 'Logro 1' }]);
    gemini.generateReply.mockResolvedValue(fakePlanJson([{ title: 'Paso', description: 'desc' }]));

    const goal = await service.generate(userId, userGameId);
    const stepId = goal.planSteps[0].id;

    const marked = await service.toggleStep(userId, stepId, true);
    expect(marked.planSteps[0].done).toBe(true);
    expect(marked.planSteps[0].doneAt).not.toBeNull();

    const unmarked = await service.toggleStep(userId, stepId, false);
    expect(unmarked.planSteps[0].done).toBe(false);
    expect(unmarked.planSteps[0].doneAt).toBeNull();
  });

  it('rechaza marcar un paso que no es del usuario', async () => {
    const { userId, userGameId } = await createUserWithGame([{ name: 'Logro 1' }]);
    gemini.generateReply.mockResolvedValue(fakePlanJson([{ title: 'Paso', description: 'desc' }]));
    const goal = await service.generate(userId, userGameId);

    const other = await prisma.user.create({ data: { username: 'otro2', displayName: 'Otro' }, select: { id: true } });

    await expect(service.toggleStep(other.id, goal.planSteps[0].id, true)).rejects.toThrow('no es tuyo');
  });
});
