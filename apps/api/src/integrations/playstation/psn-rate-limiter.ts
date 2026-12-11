import { PsnRateLimitError } from './psn.errors';

/**
 * Sony no documenta su limite; la comunidad midio unas 300 peticiones cada 15
 * minutos. Nos quedamos algo por debajo porque todos los usuarios comparten la
 * misma cuenta de servicio, y un bloqueo los deja a todos sin PlayStation.
 */
const REQUEST_LIMIT = 290;
const WINDOW_MS = 15 * 60_000;

/** Ventana deslizante en memoria. */
export class PsnRateLimiter {
  private readonly sentAt: number[] = [];
  private blockedUntil = 0;

  constructor(
    private readonly limit = REQUEST_LIMIT,
    private readonly windowMs = WINDOW_MS,
  ) {}

  /**
   * Consume una peticion o lanza si no queda cupo.
   *
   * `reserve` son las que se dejan libres: la sincronizacion, que gasta cientos,
   * no debe impedir que otra persona vincule su cuenta.
   */
  take(reserve = 0): void {
    const now = Date.now();

    if (now < this.blockedUntil) {
      throw new PsnRateLimitError(this.blockedUntil - now);
    }

    while (this.sentAt.length > 0 && this.sentAt[0] <= now - this.windowMs) {
      this.sentAt.shift();
    }

    if (this.sentAt.length >= this.limit - reserve) {
      throw new PsnRateLimitError(this.sentAt[0] + this.windowMs - now);
    }

    this.sentAt.push(now);
  }

  /** Sony ya nos corto: no insistir hasta que pase la ventana entera. */
  block(): PsnRateLimitError {
    this.blockedUntil = Date.now() + this.windowMs;
    return new PsnRateLimitError(this.windowMs);
  }
}
