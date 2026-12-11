import { createHash } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import { ThrottlerGuard } from '@nestjs/throttler';
import type { Request } from 'express';

/**
 * Limite de peticiones por sesion y no por IP. Quien llama es el servidor de la
 * web, siempre con la misma IP: contando por IP, un amigo recargando la pagina
 * dejaria sin servicio a todos los demas.
 */
@Injectable()
export class UserThrottlerGuard extends ThrottlerGuard {
  protected override async getTracker(request: Request): Promise<string> {
    const { authorization } = request.headers;
    return authorization
      ? createHash('sha256').update(authorization).digest('hex')
      : (request.ip ?? 'desconocida');
  }
}
