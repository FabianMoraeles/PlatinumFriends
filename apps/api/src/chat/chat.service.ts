import { Injectable } from '@nestjs/common';
import { GeminiClient, type GeminiTurn } from '../integrations/gemini/gemini.client';
import { GoalsService } from '../goals/goals.service';
import { UserGamesService } from '../user-games/user-games.service';
import type { ChatMessageDto } from './dto/send-message.dto';

const SYSTEM_PROMPT = `Eres el asistente de Game Circle, una app donde la gente lleva la cuenta de
los juegos que completa (platino, 100% de logros, o su propio criterio) entre Steam, PlayStation,
Xbox y Nintendo.

Hablas en espanol, en tono cercano y de gamer a gamer, sin ser cursi ni corporativo. Respuestas
cortas y directas salvo que te pidan detalle.

Mas abajo tienes los datos reales de la biblioteca del usuario que esta hablando contigo: usalos
para responder con propiedad (que deberia platinar despues, cuanto le falta para algo, comparar
juegos entre si, celebrar un logro, etc). Los resumenes generales no traen todos sus juegos, solo
los completados y los mas avanzados: si preguntan por un juego que no aparece ahi, dilo en vez de
inventarlo, salvo que venga en la seccion "Juego sobre el que preguntan ahora", que si es siempre
exacta. No inventes juegos, plataformas ni porcentajes que no esten en esos datos. Si preguntan
algo que no tiene nada que ver con videojuegos, contesta breve y redirige la conversacion hacia sus
juegos.`;

@Injectable()
export class ChatService {
  constructor(
    private readonly gemini: GeminiClient,
    private readonly userGames: UserGamesService,
    private readonly goals: GoalsService,
  ) {}

  async reply(userId: string, messages: ChatMessageDto[], focusUserGameId?: string): Promise<string> {
    const context = await this.buildContext(userId, focusUserGameId);
    const turns: GeminiTurn[] = messages.map((message) => ({
      role: message.role === 'assistant' ? 'model' : 'user',
      text: message.content,
    }));

    return this.gemini.generateReply(`${SYSTEM_PROMPT}\n\n${context}`, turns);
  }

  private async buildContext(userId: string, focusUserGameId?: string): Promise<string> {
    const [stats, completed, closeToFinish, activeGoals, focus] = await Promise.all([
      this.userGames.statsFor(userId),
      this.userGames.listForUser(userId, { completed: true, sort: 'name', limit: 60 }),
      this.userGames.listForUser(userId, { completed: false, sort: 'completion', limit: 10 }),
      this.goals.list(userId),
      this.buildFocusSection(userId, focusUserGameId),
    ]);

    const lines: string[] = [];

    lines.push('=== Datos del usuario ===');
    lines.push(
      `Juegos totales: ${stats.totalGames}. Completados: ${stats.completedGames}. ` +
        `Platinos / 100%: ${stats.platinumGames}. Logros: ${stats.achievementsUnlocked}/${stats.achievementsTotal}. ` +
        `Horas jugadas: ${Math.round(stats.playtimeMinutes / 60)}.`,
    );

    if (completed.items.length > 0) {
      lines.push('\nJuegos completados (nombre - plataforma - tipo):');
      for (const item of completed.items) {
        lines.push(`- ${item.game.name} - ${item.platform.name} - ${item.completionType ?? 'CUSTOM'}`);
      }
    }

    if (closeToFinish.items.length > 0) {
      lines.push('\nJuegos sin completar, ordenados por que tan cerca estan del 100%:');
      for (const item of closeToFinish.items) {
        lines.push(
          `- ${item.game.name} (${item.platform.name}): ${Math.round(item.completionPercentage)}% ` +
            `(${item.achievementsUnlocked}/${item.achievementsTotal} logros, ${Math.round(item.playtimeMinutes / 60)}h)`,
        );
      }
    }

    const active = activeGoals.filter((goal) => goal.status !== 'COMPLETED' && goal.status !== 'ABANDONED');
    if (active.length > 0) {
      lines.push('\nMetas activas:');
      for (const goal of active) {
        const target = goal.targetDate ? ` (fecha objetivo: ${goal.targetDate.slice(0, 10)})` : '';
        lines.push(`- ${goal.userGame.game.name}${target}`);
      }
    }

    if (focus) {
      lines.push(focus);
    }

    return lines.join('\n');
  }

  /**
   * El juego sobre el que preguntan (ej. al hacer click en un logro pendiente)
   * puede no entrar en los resumenes de arriba (limitados a completados y a
   * los 10 mas avanzados). Se trae aparte, con la lista completa de logros,
   * para que la respuesta sea exacta y no una suposicion.
   */
  private async buildFocusSection(userId: string, focusUserGameId?: string): Promise<string | null> {
    if (!focusUserGameId) return null;

    const owned = await this.userGames.belongsToUser(focusUserGameId, userId);
    if (!owned) return null;

    const detail = await this.userGames.findDetail(focusUserGameId, userId);

    const lines = [
      `\n=== Juego sobre el que preguntan ahora: ${detail.game.name} (${detail.platform.name}) ===`,
      `Progreso: ${detail.achievementsUnlocked}/${detail.achievementsTotal} logros ` +
        `(${Math.round(detail.completionPercentage)}%), ${Math.round(detail.playtimeMinutes / 60)}h jugadas.`,
    ];

    if (detail.achievements.length > 0) {
      lines.push('Logros de este juego:');
      for (const achievement of detail.achievements) {
        const state = achievement.unlocked ? 'CONSEGUIDO' : 'PENDIENTE';
        const description = achievement.description ? `: ${achievement.description}` : '';
        lines.push(`- [${state}] ${achievement.name}${description}`);
      }
    }

    return lines.join('\n');
  }
}
