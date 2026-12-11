import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  exchangeAccessCodeForAuthTokens,
  exchangeNpssoForAccessCode,
  exchangeRefreshTokenForAuthTokens,
  type AuthTokensResponse,
} from 'psn-api';
import { PsnCredentialsError, PsnNotConfiguredError, PsnUnavailableError } from './psn.errors';
import { withTimeout } from './psn-timeout';

interface Tokens {
  accessToken: string;
  accessExpiresAt: number;
  refreshToken: string;
  refreshExpiresAt: number;
}

/** Se renueva un poco antes para no gastar una peticion con un token a punto de morir. */
const EXPIRY_MARGIN_MS = 60_000;

/** Tras un rechazo de Sony se espera antes de reintentar, para no martillear el login. */
const FAILURE_COOLDOWN_MS = 60_000;

const DAY_MS = 24 * 60 * 60 * 1000;
const EXPIRY_WARNING_MS = 7 * DAY_MS;

/**
 * Sesion de la cuenta de servicio.
 *
 * Hay UNA sola, la de quien administra Game Circle, y con ella se leen los
 * trofeos publicos de todos. Nunca se le pide el NPSSO a un usuario: equivale
 * a su contrasena.
 */
@Injectable()
export class PsnAuth {
  private readonly logger = new Logger(PsnAuth.name);
  private tokens: Tokens | null = null;
  private pending: Promise<Tokens> | null = null;
  private failedUntil = 0;

  constructor(private readonly config: ConfigService) {}

  isConfigured(): boolean {
    return Boolean(this.npsso());
  }

  async accessToken(): Promise<string> {
    if (this.tokens && Date.now() < this.tokens.accessExpiresAt - EXPIRY_MARGIN_MS) {
      return this.tokens.accessToken;
    }

    // Varias peticiones a la vez comparten la misma renovacion.
    this.pending ??= this.renew().finally(() => {
      this.pending = null;
    });
    return (await this.pending).accessToken;
  }

  /** Sony rechazo este token antes de tiempo: la proxima peticion lo renueva. */
  invalidate(accessToken: string): void {
    if (this.tokens?.accessToken === accessToken) {
      this.tokens.accessExpiresAt = 0;
    }
  }

  private async renew(): Promise<Tokens> {
    const npsso = this.npsso();
    if (!npsso) {
      throw new PsnNotConfiguredError();
    }
    if (Date.now() < this.failedUntil) {
      throw new PsnCredentialsError();
    }

    try {
      const tokens = (await this.refresh()) ?? (await this.login(npsso));
      this.tokens = tokens;
      this.warnIfExpiring(tokens);
      return tokens;
    } catch (error) {
      // fetch lanza TypeError cuando falla la red: eso no es culpa de la credencial.
      if (error instanceof TypeError) {
        this.logger.warn(`No se pudo contactar con Sony para autenticar: ${error.message}`);
        throw new PsnUnavailableError();
      }

      this.tokens = null;
      this.failedUntil = Date.now() + FAILURE_COOLDOWN_MS;
      this.logger.error(
        'Sony rechazo PSN_NPSSO y PlayStation no se puede sincronizar. Saca uno nuevo en ' +
          'https://ca.account.sony.com/api/v1/ssocookie, ponlo en el .env y reinicia la API.',
      );
      throw new PsnCredentialsError();
    }
  }

  /** Null si no hay refresh token o Sony ya no lo acepta: entonces toca el NPSSO. */
  private async refresh(): Promise<Tokens | null> {
    if (!this.tokens || Date.now() >= this.tokens.refreshExpiresAt) return null;

    return toTokens(await withTimeout(exchangeRefreshTokenForAuthTokens(this.tokens.refreshToken)));
  }

  private async login(npsso: string): Promise<Tokens> {
    const code = await withTimeout(exchangeNpssoForAccessCode(npsso));
    const tokens = toTokens(await withTimeout(exchangeAccessCodeForAuthTokens(code)));
    if (!tokens) {
      throw new Error('Sony no devolvio un access token');
    }
    return tokens;
  }

  private warnIfExpiring(tokens: Tokens): void {
    const remaining = tokens.refreshExpiresAt - Date.now();
    if (remaining < EXPIRY_WARNING_MS) {
      this.logger.warn(
        `La sesion de PlayStation caduca en ${Math.max(0, Math.floor(remaining / DAY_MS))} dias. ` +
          'Renueva PSN_NPSSO antes de que se corte.',
      );
    }
  }

  private npsso(): string | undefined {
    return this.config.get<string>('PSN_NPSSO')?.trim() || undefined;
  }
}

/** `psn-api` no lanza cuando Sony rechaza el canje: devuelve los campos vacios. */
function toTokens(response: AuthTokensResponse): Tokens | null {
  if (!response.accessToken || !response.refreshToken) return null;

  const now = Date.now();
  return {
    accessToken: response.accessToken,
    accessExpiresAt: now + response.expiresIn * 1000,
    refreshToken: response.refreshToken,
    refreshExpiresAt: now + response.refreshTokenExpiresIn * 1000,
  };
}
