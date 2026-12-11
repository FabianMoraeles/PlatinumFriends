import { Body, Controller, HttpCode, HttpStatus, Post, UseGuards } from '@nestjs/common';
import type { SessionGrant } from '@gc/types';
import { InternalSecretGuard } from '../common/guards/internal-secret.guard';
import { AuthService } from './auth.service';
import { OAuthLoginDto } from './dto/oauth-login.dto';
import { RefreshDto } from './dto/refresh.dto';

/**
 * Endpoints internos: solo los llama el servidor de Next.js con el secreto
 * compartido. El navegador nunca los toca.
 */
@Controller('auth')
@UseGuards(InternalSecretGuard)
export class AuthController {
  constructor(private readonly auth: AuthService) {}

  @Post('oauth')
  @HttpCode(HttpStatus.OK)
  login(@Body() dto: OAuthLoginDto): Promise<SessionGrant> {
    return this.auth.loginWithOAuth(dto);
  }

  @Post('refresh')
  @HttpCode(HttpStatus.OK)
  refresh(@Body() dto: RefreshDto): Promise<SessionGrant> {
    return this.auth.refresh(dto.userId);
  }
}
