import { z } from 'zod';

/**
 * Entorno del servidor de Next.js. Estas variables nunca llegan al navegador:
 * el secreto interno y el de Auth.js viven solo aqui.
 */
const serverEnvSchema = z.object({
  API_URL: z.string().url().default('http://localhost:4000/api/v1'),
  INTERNAL_API_SECRET: z.string().min(16, 'INTERNAL_API_SECRET es obligatorio'),
  AUTH_SECRET: z.string().min(16, 'AUTH_SECRET es obligatorio'),
});

let cachedServerEnv: z.infer<typeof serverEnvSchema> | null = null;

export function serverEnv() {
  if (!cachedServerEnv) {
    cachedServerEnv = parse(serverEnvSchema, 'Configuracion de Next.js invalida');
  }
  return cachedServerEnv;
}

/**
 * Credenciales de Discord. No se validan con un throw a proposito: si faltan,
 * la aplicacion tiene que seguir funcionando y explicar que hace falta, en vez
 * de responder 500 en todas las paginas que consultan la sesion.
 */
export function discordCredentials() {
  return {
    clientId: process.env.AUTH_DISCORD_ID?.trim() ?? '',
    clientSecret: process.env.AUTH_DISCORD_SECRET?.trim() ?? '',
  };
}

export function isDiscordConfigured(): boolean {
  const { clientId, clientSecret } = discordCredentials();
  return clientId.length > 0 && clientSecret.length > 0;
}

function parse<T extends z.ZodType>(schema: T, title: string): z.infer<T> {
  const parsed = schema.safeParse(process.env);

  if (!parsed.success) {
    const details = parsed.error.issues
      .map((issue) => `  - ${issue.path.join('.')}: ${issue.message}`)
      .join('\n');
    throw new Error(`${title}:\n${details}\n\nCopia .env.example a .env en la raiz del repo.`);
  }

  return parsed.data;
}
