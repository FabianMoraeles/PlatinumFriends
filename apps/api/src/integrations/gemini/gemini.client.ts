import {
  HttpException,
  HttpStatus,
  Injectable,
  Logger,
  ServiceUnavailableException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

/**
 * Cliente HTTP puro contra la API de Gemini (Google Generative Language).
 *
 * Igual que steam.client.ts: aqui viven las formas crudas de la API y nada
 * mas, sin logica de dominio. Vive en integrations/ (no en chat/) porque lo
 * usan tanto el chat como la generacion de planes de platino en goals/.
 */

export class GeminiNotConfiguredError extends HttpException {
  constructor() {
    super(
      'Falta GEMINI_API_KEY. Consiguela gratis en https://aistudio.google.com/apikey y ponla en el .env.',
      HttpStatus.SERVICE_UNAVAILABLE,
    );
    this.name = 'GeminiNotConfiguredError';
  }
}

export class GeminiAccessError extends HttpException {
  constructor(
    readonly geminiStatus: number,
    message: string,
  ) {
    super(message, geminiStatus === 429 ? HttpStatus.TOO_MANY_REQUESTS : HttpStatus.BAD_GATEWAY);
    this.name = 'GeminiAccessError';
  }
}

export interface GeminiTurn {
  role: 'user' | 'model';
  text: string;
}

export interface GeminiOptions {
  /** 'application/json' para respuestas estructuradas (planes, etc). */
  responseMimeType?: string;
  /** JSON Schema que debe cumplir la respuesta cuando responseMimeType es JSON. */
  responseSchema?: Record<string, unknown>;
  /** Sobreescribe el limite de tokens de salida por defecto. */
  maxOutputTokens?: number;
  /** Tokens de "pensamiento" antes de responder. 0 los desactiva: en modelos
   * "flash" eso libera todo el presupuesto de maxOutputTokens para la
   * respuesta de verdad, en vez de gastarlo pensando y truncar el JSON. */
  thinkingBudget?: number;
}

const REQUEST_TIMEOUT_MS = 30_000;
const MAX_OUTPUT_TOKENS = 2048;

/** Los modelos "flash" devuelven 503 con cierta frecuencia cuando hay mucha
 * demanda; el propio mensaje de Google dice que es momentaneo. */
const MAX_ATTEMPTS = 3;
const RETRY_DELAYS_MS = [600, 1_500];

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

@Injectable()
export class GeminiClient {
  private readonly logger = new Logger(GeminiClient.name);

  constructor(private readonly config: ConfigService) {}

  isConfigured(): boolean {
    return Boolean(this.config.get<string>('GEMINI_API_KEY'));
  }

  async generateReply(
    systemInstruction: string,
    turns: GeminiTurn[],
    options?: GeminiOptions,
  ): Promise<string> {
    const key = this.config.get<string>('GEMINI_API_KEY');
    if (!key) {
      throw new GeminiNotConfiguredError();
    }

    const model = this.config.get<string>('GEMINI_MODEL') ?? 'gemini-3.6-flash';
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${key}`;
    const body = JSON.stringify({
      systemInstruction: { role: 'system', parts: [{ text: systemInstruction }] },
      contents: turns.map((turn) => ({ role: turn.role, parts: [{ text: turn.text }] })),
      generationConfig: {
        temperature: 0.8,
        maxOutputTokens: options?.maxOutputTokens ?? MAX_OUTPUT_TOKENS,
        ...(options?.responseMimeType ? { responseMimeType: options.responseMimeType } : {}),
        ...(options?.responseSchema ? { responseSchema: options.responseSchema } : {}),
        ...(options?.thinkingBudget !== undefined
          ? { thinkingConfig: { thinkingBudget: options.thinkingBudget } }
          : {}),
      },
    });

    for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt += 1) {
      let response: Response;
      try {
        response = await fetch(url, {
          method: 'POST',
          signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
          headers: { 'content-type': 'application/json' },
          body,
        });
      } catch (cause) {
        if (attempt < MAX_ATTEMPTS) {
          this.logger.warn(`Gemini no respondio (intento ${attempt}): ${String(cause)}`);
          await sleep(RETRY_DELAYS_MS[attempt - 1]);
          continue;
        }
        this.logger.warn(`Gemini no respondio: ${String(cause)}`);
        throw new ServiceUnavailableException('Gemini no responde ahora mismo. Intentalo mas tarde.');
      }

      if (response.status === 401 || response.status === 403) {
        throw new GeminiAccessError(
          response.status,
          'Gemini rechazo la API key. Revisa GEMINI_API_KEY en el .env.',
        );
      }

      if (!response.ok && (response.status === 429 || response.status >= 500) && attempt < MAX_ATTEMPTS) {
        this.logger.warn(`Gemini respondio ${response.status} (intento ${attempt}), reintentando`);
        await sleep(RETRY_DELAYS_MS[attempt - 1]);
        continue;
      }

      if (response.status === 429) {
        throw new GeminiAccessError(429, 'Gemini esta limitando las peticiones. Intentalo en un rato.');
      }

      if (!response.ok) {
        const errorBody = await response.text();
        this.logger.warn(`Gemini respondio ${response.status}: ${errorBody.slice(0, 300)}`);
        throw new ServiceUnavailableException('Gemini no pudo responder ahora mismo.');
      }

      const data = (await response.json()) as {
        candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
        promptFeedback?: { blockReason?: string };
      };

      const text = data.candidates?.[0]?.content?.parts?.map((part) => part.text ?? '').join('') ?? '';

      if (!text) {
        if (data.promptFeedback?.blockReason) {
          throw new GeminiAccessError(400, 'Gemini no pudo responder a eso.');
        }
        throw new ServiceUnavailableException('Gemini no devolvio una respuesta.');
      }

      return text.trim();
    }

    // Inalcanzable: el bucle siempre retorna o lanza en el ultimo intento.
    throw new ServiceUnavailableException('Gemini no responde ahora mismo. Intentalo mas tarde.');
  }
}
