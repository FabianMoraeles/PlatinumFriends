import 'next-auth';
import 'next-auth/jwt';

declare module 'next-auth' {
  interface Session {
    userId?: string;
    username?: string;
    /** Token emitido por NestJS para llamar a /api/v1 en nombre del usuario. */
    accessToken?: string;
  }
}

declare module 'next-auth/jwt' {
  interface JWT {
    userId?: string;
    username?: string;
    accessToken?: string;
    accessTokenExpiresAt?: number;
    isNewUser?: boolean;
  }
}
