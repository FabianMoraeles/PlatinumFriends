import { describe, expect, it, vi } from 'vitest';
import { ChatService } from './chat.service';
import type { GeminiClient } from '../integrations/gemini/gemini.client';

/**
 * El adaptador de Gemini es falso: lo que importa aqui es que el servicio
 * arme el contexto con los datos reales del usuario y se lo pase al modelo,
 * no que Gemini responda de verdad.
 */

function buildService(overrides: {
  stats?: Partial<Awaited<ReturnType<any>>>;
  completed?: any[];
  closeToFinish?: any[];
  goals?: any[];
  focusOwner?: boolean;
  focusDetail?: any;
}) {
  const generateReply = vi.fn().mockResolvedValue('Respuesta de Gemini');
  const gemini = { generateReply } as unknown as GeminiClient;

  const userGames = {
    statsFor: vi.fn().mockResolvedValue({
      totalGames: 10,
      completedGames: 3,
      platinumGames: 2,
      achievementsUnlocked: 40,
      achievementsTotal: 100,
      playtimeMinutes: 600,
      averageCompletion: 50,
      activeGoals: 1,
      completedGoals: 1,
      byPlatform: [],
      ...overrides.stats,
    }),
    listForUser: vi.fn().mockImplementation(async (_userId: string, filters: { completed?: boolean }) => ({
      items: filters.completed ? (overrides.completed ?? []) : (overrides.closeToFinish ?? []),
      total: 0,
      page: 1,
      pageSize: 24,
    })),
    belongsToUser: vi.fn().mockResolvedValue(overrides.focusOwner ?? false),
    findDetail: vi.fn().mockResolvedValue(overrides.focusDetail),
  };

  const goals = {
    list: vi.fn().mockResolvedValue(overrides.goals ?? []),
  };

  const service = new ChatService(gemini, userGames as any, goals as any);
  return { service, generateReply, userGames, goals };
}

describe('ChatService', () => {
  it('pasa el mensaje del usuario a Gemini junto con sus estadisticas reales', async () => {
    const { service, generateReply } = buildService({});

    const reply = await service.reply('user-1', [{ role: 'user', content: 'Que deberia platinar?' }]);

    expect(reply).toBe('Respuesta de Gemini');
    const [systemPrompt, turns] = generateReply.mock.calls[0];
    expect(systemPrompt).toContain('Juegos totales: 10');
    expect(systemPrompt).toContain('Platinos / 100%: 2');
    expect(turns).toEqual([{ role: 'user', text: 'Que deberia platinar?' }]);
  });

  it('traduce el rol "assistant" a "model" para Gemini', async () => {
    const { service, generateReply } = buildService({});

    await service.reply('user-1', [
      { role: 'user', content: 'Hola' },
      { role: 'assistant', content: 'Hola, en que te ayudo?' },
      { role: 'user', content: 'Cuentame de mis platinos' },
    ]);

    const [, turns] = generateReply.mock.calls[0];
    expect(turns).toEqual([
      { role: 'user', text: 'Hola' },
      { role: 'model', text: 'Hola, en que te ayudo?' },
      { role: 'user', text: 'Cuentame de mis platinos' },
    ]);
  });

  it('incluye los juegos completados y los mas cerca de terminar en el contexto', async () => {
    const { service, generateReply } = buildService({
      completed: [
        {
          game: { name: 'Sekiro' },
          platform: { name: 'Steam' },
          completionType: 'PLATFORM_100_PERCENT',
        },
      ],
      closeToFinish: [
        {
          game: { name: 'Hollow Knight' },
          platform: { name: 'Steam' },
          completionPercentage: 92,
          achievementsUnlocked: 46,
          achievementsTotal: 50,
          playtimeMinutes: 1200,
        },
      ],
    });

    await service.reply('user-1', [{ role: 'user', content: 'hola' }]);

    const [systemPrompt] = generateReply.mock.calls[0];
    expect(systemPrompt).toContain('Sekiro - Steam - PLATFORM_100_PERCENT');
    expect(systemPrompt).toContain('Hollow Knight (Steam): 92%');
  });

  it('incluye las metas activas pero no las completadas ni abandonadas', async () => {
    const { service, generateReply } = buildService({
      goals: [
        { status: 'IN_PROGRESS', targetDate: null, userGame: { game: { name: 'Elden Ring' } } },
        { status: 'COMPLETED', targetDate: null, userGame: { game: { name: 'Cuphead' } } },
        { status: 'ABANDONED', targetDate: null, userGame: { game: { name: 'Terraria' } } },
      ],
    });

    await service.reply('user-1', [{ role: 'user', content: 'hola' }]);

    const [systemPrompt] = generateReply.mock.calls[0];
    expect(systemPrompt).toContain('Elden Ring');
    expect(systemPrompt).not.toContain('Cuphead');
    expect(systemPrompt).not.toContain('Terraria');
  });

  describe('juego enfocado (click en un logro pendiente)', () => {
    it('incluye el juego y sus logros aunque no salga en los resumenes generales', async () => {
      const { service, generateReply, userGames } = buildService({
        focusOwner: true,
        focusDetail: {
          game: { name: 'Sonic Racing: CrossWorlds' },
          platform: { name: 'Steam' },
          achievementsUnlocked: 3,
          achievementsTotal: 20,
          completionPercentage: 15,
          playtimeMinutes: 120,
          achievements: [
            { name: 'Ansia de potencia', description: 'Consigue todas las piezas de tipo potencia.', unlocked: false },
            { name: 'Primera vuelta', description: null, unlocked: true },
          ],
        },
      });

      await service.reply(
        'user-1',
        [{ role: 'user', content: 'Como consigo el logro Ansia de potencia?' }],
        'ug-1',
      );

      expect(userGames.belongsToUser).toHaveBeenCalledWith('ug-1', 'user-1');
      const [systemPrompt] = generateReply.mock.calls[0];
      expect(systemPrompt).toContain('Sonic Racing: CrossWorlds (Steam)');
      expect(systemPrompt).toContain('[PENDIENTE] Ansia de potencia: Consigue todas las piezas de tipo potencia.');
      expect(systemPrompt).toContain('[CONSEGUIDO] Primera vuelta');
    });

    it('ignora el juego enfocado si no pertenece al usuario que pregunta', async () => {
      const { service, generateReply, userGames } = buildService({
        focusOwner: false,
        focusDetail: { game: { name: 'Juego de otro' }, platform: { name: 'Steam' }, achievements: [] },
      });

      await service.reply('user-1', [{ role: 'user', content: 'hola' }], 'ug-ajeno');

      expect(userGames.findDetail).not.toHaveBeenCalled();
      const [systemPrompt] = generateReply.mock.calls[0];
      expect(systemPrompt).not.toContain('Juego de otro');
    });
  });
});
