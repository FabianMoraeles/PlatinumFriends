import { CanActivate, ExecutionContext, Injectable, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { timingSafeEqual } from 'node:crypto';
import type { Request } from 'express';

export const INTERNAL_SECRET_HEADER = 'x-internal-secret';

/**
 * Protege los endpoints que solo puede llamar el servidor de Next.js.
 * El secreto nunca viaja al navegador, asi que un cliente no puede crear
 * sesiones a nombre de otro usuario.
 */
@Injectable()
export class InternalSecretGuard implements CanActivate {
  constructor(private readonly config: ConfigService) {}

  canActivate(context: ExecutionContext): boolean {
    const request = context.switchToHttp().getRequest<Request>();
    const provided = request.header(INTERNAL_SECRET_HEADER);
    const expected = this.config.get<string>('INTERNAL_API_SECRET');

    if (!provided || !expected || !safeCompare(provided, expected)) {
      throw new UnauthorizedException('Secreto interno invalido');
    }

    return true;
  }
}

function safeCompare(a: string, b: string): boolean {
  const bufferA = Buffer.from(a);
  const bufferB = Buffer.from(b);
  if (bufferA.length !== bufferB.length) {
    return false;
  }
  return timingSafeEqual(bufferA, bufferB);
}
