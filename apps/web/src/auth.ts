import NextAuth from 'next-auth';
import Discord from 'next-auth/providers/discord';
import { api } from '@/lib/api';
import { discordCredentials } from '@/lib/env';

/**
 * Auth.js solo resuelve el OAuth con Discord. La cuenta de Game Circle la crea
 * NestJS: aqui unicamente guardamos en el token el id de usuario y el access
 * token que emite el backend.
 */

interface DiscordProfile {
  id: string;
  username: string;
  global_name?: string | null;
  avatar?: string | null;
  email?: string | null;
}

/** Margen con el que se renueva el access token antes de que caduque. */
const REFRESH_WINDOW_MS = 24 * 60 * 60 * 1000;

export const { handlers, auth, signIn, signOut } = NextAuth(() => {
  const discord = discordCredentials();

  return {
    providers: [
      Discord({
        clientId: discord.clientId,
        clientSecret: discord.clientSecret,
        // Discord manda `iss` al volver del login y Auth.js lo compara con esto.
        // Sin declararlo espera un valor generico y rechaza el acceso.
        issuer: 'https://discord.com',
        authorization: 'https://discord.com/oauth2/authorize?scope=identify+email',
      }),
    ],
    session: { strategy: 'jwt', maxAge: 30 * 24 * 60 * 60 },
    pages: { signIn: '/login', error: '/login' },
    callbacks: {
      async jwt({ token, account, profile }) {
        // Primer paso tras volver de Discord: creamos o recuperamos el perfil.
        if (account?.provider === 'discord' && profile) {
          const discord = profile as unknown as DiscordProfile;
          const grant = await api.loginWithOAuth({
            provider: 'discord',
            providerAccountId: discord.id,
            displayName: discord.global_name || discord.username,
            providerUsername: discord.username,
            email: discord.email ?? null,
            avatarUrl: discordAvatarUrl(discord),
          });

          token.userId = grant.user.id;
          token.username = grant.user.username;
          token.accessToken = grant.accessToken;
          token.accessTokenExpiresAt = grant.accessTokenExpiresAt;
          token.isNewUser = grant.isNewUser;
          return token;
        }

        // Renovacion silenciosa en visitas posteriores.
        if (
          token.userId &&
          (!token.accessTokenExpiresAt ||
            Date.now() > token.accessTokenExpiresAt - REFRESH_WINDOW_MS)
        ) {
          const grant = await api.refreshSession(token.userId);
          token.username = grant.user.username;
          token.accessToken = grant.accessToken;
          token.accessTokenExpiresAt = grant.accessTokenExpiresAt;
        }

        return token;
      },

      session({ session, token }) {
        // Solo copiamos lo que existe: el tipo de sesion de Auth.js declara
        // userId como obligatorio y aun no lo esta durante el primer paso.
        if (token.userId) session.userId = token.userId;
        if (token.username) session.username = token.username;
        if (token.accessToken) session.accessToken = token.accessToken;
        return session;
      },
    },
  };
});

function discordAvatarUrl(profile: DiscordProfile): string {
  if (!profile.avatar) {
    // Avatar por defecto de Discord, derivado del snowflake del usuario.
    const index = Number((BigInt(profile.id) >> 22n) % 6n);
    return `https://cdn.discordapp.com/embed/avatars/${index}.png`;
  }

  const extension = profile.avatar.startsWith('a_') ? 'gif' : 'png';
  return `https://cdn.discordapp.com/avatars/${profile.id}/${profile.avatar}.${extension}?size=256`;
}
