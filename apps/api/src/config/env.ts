import { z } from 'zod';

/**
 * Validacion de entorno al arrancar. Si falta un secreto, el proceso muere
 * inmediatamente en vez de fallar a mitad de un login.
 */
const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().positive().default(4000),
  DATABASE_URL: z.string().min(1, 'DATABASE_URL es obligatorio'),
  API_JWT_SECRET: z.string().min(16, 'API_JWT_SECRET debe tener al menos 16 caracteres'),
  INTERNAL_API_SECRET: z
    .string()
    .min(16, 'INTERNAL_API_SECRET debe tener al menos 16 caracteres'),
  CORS_ORIGINS: z.string().default('http://localhost:3000'),
  ACCESS_TOKEN_TTL_SECONDS: z.coerce.number().int().positive().default(60 * 60 * 24 * 7),

  /** Donde vive el frontend, para volver a el tras el OpenID de Steam. */
  WEB_URL: z.string().url().default('http://localhost:3000'),
  /** URL publica de esta API: Steam redirige aqui, asi que debe ser alcanzable. */
  API_PUBLIC_URL: z.string().url().default('http://localhost:4000/api/v1'),
  /**
   * Opcional: sin ella se puede vincular la cuenta de Steam pero no importar
   * la biblioteca. https://steamcommunity.com/dev/apikey
   */
  STEAM_API_KEY: z.string().optional(),
  /**
   * Opcional: sin ella no se puede vincular PlayStation. Es el NPSSO de UNA
   * cuenta de servicio, nunca el de un usuario, y equivale a su contrasena.
   * https://ca.account.sony.com/api/v1/ssocookie
   */
  PSN_NPSSO: z.string().optional(),
  /**
   * Opcional: sin ella el chat responde con un aviso en vez de conversar.
   * Gratis en https://aistudio.google.com/apikey
   */
  GEMINI_API_KEY: z.string().optional(),
  GEMINI_MODEL: z.string().default('gemini-3.6-flash'),
});

export type Env = z.infer<typeof envSchema> & { corsOrigins: string[] };

export function loadEnv(source: NodeJS.ProcessEnv = process.env): Env {
  const parsed = envSchema.safeParse(source);

  if (!parsed.success) {
    const details = parsed.error.issues
      .map((issue) => `  - ${issue.path.join('.')}: ${issue.message}`)
      .join('\n');
    throw new Error(`Configuracion invalida:\n${details}`);
  }

  return {
    ...parsed.data,
    corsOrigins: parsed.data.CORS_ORIGINS.split(',')
      .map((origin) => origin.trim())
      .filter(Boolean),
  };
}
