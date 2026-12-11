import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  Logger,
  ServiceUnavailableException,
} from '@nestjs/common';
import type { Goal } from '@gc/types';
import { GeminiClient } from '../integrations/gemini/gemini.client';
import { PrismaService } from '../prisma/prisma.service';
import { UserGamesService } from '../user-games/user-games.service';
import { GoalsService } from './goals.service';

interface RawPlanStep {
  title?: string;
  description?: string;
  achievementName?: string;
}

interface RawPlan {
  summary?: string;
  steps?: RawPlanStep[];
}

const PLAN_RESPONSE_SCHEMA = {
  type: 'object',
  properties: {
    summary: { type: 'string' },
    steps: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          title: { type: 'string' },
          description: { type: 'string' },
          achievementName: { type: 'string' },
        },
        required: ['title', 'description'],
      },
    },
  },
  required: ['summary', 'steps'],
};

const PLAN_SYSTEM_INSTRUCTION = `Eres un experto en videojuegos ayudando a planificar el 100%/platino de
un juego. Te dan el nombre del juego y la lista de logros que le faltan a un jugador. Devuelve un
plan practico y ordenado para conseguirlos todos de la forma mas eficiente, agrupando en un mismo
paso los logros que se consiguen juntos (misma partida, misma ruta, mismo modo, misma mecanica)
cuando tenga sentido. No repitas el mismo logro en dos pasos. El campo "achievementName" de un
paso debe copiar EXACTAMENTE el nombre de un logro de la lista cuando el paso corresponda a uno
solo; dejalo vacio si el paso es general o cubre varios.

IMPORTANTE sobre el tamano del plan: como mucho 15 pasos, sin importar cuantos logros falten. Si
la lista tiene muchos logros (mas de 20), es obligatorio agrupar agresivamente por categoria o
mecanica (ej. "Sube todas las armas a nivel maximo", "Completa las 8 misiones secundarias") en vez
de un paso por logro. Se breve en cada descripcion (1-2 frases). Esto es mas importante que cubrir
cada logro individualmente por nombre.`;

/** Los planes de juegos con muchos logros pendientes producen una respuesta
 * larga; hay que darle mas presupuesto de tokens que a un mensaje de chat
 * normal. El "pensamiento" cuenta contra el mismo presupuesto de salida, asi
 * que se limita a un mínimo (este modelo no permite ponerlo en 0) para que
 * no se coma la respuesta y la deje a medias en juegos con muchos logros. */
const PLAN_MAX_OUTPUT_TOKENS = 8192;
const PLAN_THINKING_BUDGET = 512;

/**
 * Genera (con Gemini) y guarda el plan de platino de un juego como una meta
 * con pasos marcables. Vive en goals/ porque escribe directamente sobre
 * Goal/GoalPlanStep; usa Gemini solo como fuente del contenido.
 */
@Injectable()
export class GoalPlanService {
  private readonly logger = new Logger(GoalPlanService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly gemini: GeminiClient,
    private readonly goals: GoalsService,
    private readonly userGames: UserGamesService,
  ) {}

  async generate(userId: string, userGameId: string): Promise<Goal> {
    const owned = await this.userGames.belongsToUser(userGameId, userId);
    if (!owned) {
      throw new ForbiddenException('Ese juego no es tuyo');
    }

    const detail = await this.userGames.findDetail(userGameId, userId);

    if (detail.completed) {
      throw new BadRequestException('Ese juego ya esta completado, no necesita plan');
    }

    const locked = detail.achievements.filter((achievement) => !achievement.unlocked);
    if (locked.length === 0) {
      throw new BadRequestException('Este juego no tiene logros pendientes que planificar');
    }

    const plan = await this.askGemini(detail.game.name, detail.platform.name, locked);

    // Reutiliza la meta activa del juego si ya existe (misma regla que crear
    // una meta a mano): un plan no debe crear una segunda meta duplicada.
    const goal = await this.goals.create(userId, { userGameId, status: 'IN_PROGRESS' });

    // Se busca entre TODOS los logros (no solo los pendientes que se le
    // pasaron a Gemini): si el plan se regenera despues de conseguir algo, o
    // el usuario destraba un logro por su cuenta, el enlace debe seguir
    // encontrandolo para mostrar el "ya lo tienes".
    const achievementsByName = new Map(
      detail.achievements.map((achievement) => [normalize(achievement.name), achievement.id]),
    );

    await this.prisma.$transaction([
      this.prisma.goalPlanStep.deleteMany({ where: { goalId: goal.id } }),
      this.prisma.goal.update({
        where: { id: goal.id },
        data: {
          planSummary: plan.summary,
          planGeneratedAt: new Date(),
          steps: {
            create: plan.steps.map((step, index) => ({
              order: index,
              title: step.title,
              description: step.description || null,
              achievementId: step.achievementName
                ? (achievementsByName.get(normalize(step.achievementName)) ?? null)
                : null,
            })),
          },
        },
      }),
    ]);

    return this.goals.findOne(userId, goal.id);
  }

  async toggleStep(userId: string, stepId: string, done: boolean): Promise<Goal> {
    const step = await this.prisma.goalPlanStep.findUnique({
      where: { id: stepId },
      select: { goalId: true, goal: { select: { userId: true } } },
    });

    if (!step || step.goal.userId !== userId) {
      throw new ForbiddenException('Ese paso no es tuyo');
    }

    await this.prisma.goalPlanStep.update({
      where: { id: stepId },
      data: { done, doneAt: done ? new Date() : null },
    });

    return this.goals.findOne(userId, step.goalId);
  }

  private async askGemini(
    gameName: string,
    platformName: string,
    locked: Array<{ name: string; description: string | null }>,
  ): Promise<{ summary: string; steps: Array<{ title: string; description: string; achievementName?: string }> }> {
    const achievementList = locked
      .map((achievement) => `- ${achievement.name}${achievement.description ? `: ${achievement.description}` : ''}`)
      .join('\n');

    const prompt = `Juego: ${gameName} (${platformName})\n\nLogros pendientes:\n${achievementList}`;

    const raw = await this.gemini.generateReply(PLAN_SYSTEM_INSTRUCTION, [{ role: 'user', text: prompt }], {
      responseMimeType: 'application/json',
      responseSchema: PLAN_RESPONSE_SCHEMA,
      maxOutputTokens: PLAN_MAX_OUTPUT_TOKENS,
      thinkingBudget: PLAN_THINKING_BUDGET,
    });

    let parsed: RawPlan;
    try {
      parsed = JSON.parse(raw) as RawPlan;
    } catch (error) {
      this.logger.warn(
        `Plan invalido para "${gameName}" (${locked.length} logros pendientes): ${String(error)}. ` +
          `Respuesta cruda (primeros 2000 caracteres): ${raw.slice(0, 2000)}`,
      );
      throw new ServiceUnavailableException('Gemini no devolvio un plan valido. Intentalo de nuevo.');
    }

    const steps = (parsed.steps ?? [])
      .filter((step): step is Required<Pick<RawPlanStep, 'title' | 'description'>> & RawPlanStep =>
        Boolean(step.title && step.description),
      )
      .map((step) => ({
        title: step.title!.trim(),
        description: step.description!.trim(),
        achievementName: step.achievementName?.trim(),
      }));

    if (steps.length === 0) {
      throw new ServiceUnavailableException('Gemini no devolvio ningun paso. Intentalo de nuevo.');
    }

    return { summary: parsed.summary?.trim() || '', steps };
  }
}

function normalize(text: string): string {
  return text.trim().toLowerCase();
}
