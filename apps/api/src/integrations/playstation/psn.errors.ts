import { HttpException, HttpStatus } from '@nestjs/common';

/**
 * Todos extienden HttpException para que el motivo llegue al usuario en vez de
 * convertirse en un 500 generico.
 */

/** Falta PSN_NPSSO en el .env. */
export class PsnNotConfiguredError extends HttpException {
  constructor() {
    super(
      'PlayStation no esta configurado en el servidor: falta PSN_NPSSO en el .env.',
      HttpStatus.SERVICE_UNAVAILABLE,
    );
  }
}

/** Sony rechaza nuestra cuenta de servicio. Solo lo arregla quien administra. */
export class PsnCredentialsError extends HttpException {
  constructor() {
    super(
      'La conexion del servidor con PlayStation caduco. Hay que renovar PSN_NPSSO; tus datos siguen intactos.',
      HttpStatus.SERVICE_UNAVAILABLE,
    );
  }
}

/** El usuario no deja ver sus trofeos. Lo arregla el mismo en su privacidad. */
export class PsnPrivateError extends HttpException {
  constructor() {
    super(
      'PlayStation no nos deja ver esos datos. Pon tus trofeos visibles para "Cualquiera" en la privacidad de tu cuenta de PSN.',
      HttpStatus.BAD_REQUEST,
    );
  }
}

export class PsnNotFoundError extends HttpException {
  constructor() {
    super('PlayStation no encontro lo que pedimos.', HttpStatus.NOT_FOUND);
  }
}

export class PsnRateLimitError extends HttpException {
  constructor(retryInMs: number) {
    const minutes = Math.max(1, Math.ceil(retryInMs / 60_000));
    super(
      `Llegamos al limite de peticiones de PlayStation. Intentalo de nuevo en ${minutes} min.`,
      HttpStatus.TOO_MANY_REQUESTS,
    );
  }
}

/** Sony no responde o responde algo que no entendemos. Suele ser pasajero. */
export class PsnUnavailableError extends HttpException {
  constructor() {
    super(
      'PlayStation no responde ahora mismo. Intentalo mas tarde.',
      HttpStatus.SERVICE_UNAVAILABLE,
    );
  }
}
