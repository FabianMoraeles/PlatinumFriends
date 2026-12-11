import { Body, Controller, Delete, Get, HttpCode, Post, Query, Redirect, UseGuards } from '@nestjs/common';
import type { SteamConnection, SteamTrackGameResult, SyncProgress } from '@gc/types';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { JwtAuthGuard, type AuthenticatedUser } from '../../common/guards/jwt-auth.guard';
import { TrackSteamGameDto } from './dto/track-steam-game.dto';
import { SteamService } from './steam.service';
import { SteamSyncService } from './steam-sync.service';

@Controller('integrations/steam')
export class SteamController {
  constructor(
    private readonly steam: SteamService,
    private readonly sync: SteamSyncService,
  ) {}

  @Get('status')
  @UseGuards(JwtAuthGuard)
  status(@CurrentUser() user: AuthenticatedUser): Promise<SteamConnection> {
    return this.steam.getConnection(user.userId);
  }

  /** Devuelve la URL de Steam a la que debe navegar el usuario. */
  @Post('connect')
  @UseGuards(JwtAuthGuard)
  connect(@CurrentUser() user: AuthenticatedUser): Promise<{ url: string }> {
    return this.steam.buildConnectUrl(user.userId);
  }

  /**
   * Vuelta de Steam. Es publica por necesidad: quien llega aqui es el
   * navegador redirigido por Steam, sin nuestro token. La identidad viaja
   * firmada en `state` y la afirmacion se verifica contra Steam.
   */
  @Get('callback')
  @Redirect()
  async callback(@Query() query: Record<string, string>): Promise<{ url: string }> {
    return { url: await this.steam.handleCallback(query) };
  }

  @Delete('connect')
  @UseGuards(JwtAuthGuard)
  disconnect(@CurrentUser() user: AuthenticatedUser): Promise<SteamConnection> {
    return this.steam.unlink(user.userId);
  }

  /** Contesta enseguida; como va se pregunta con el GET. */
  @Post('sync')
  @UseGuards(JwtAuthGuard)
  @HttpCode(202)
  startSync(@CurrentUser() user: AuthenticatedUser): Promise<SyncProgress> {
    return this.sync.start(user.userId);
  }

  @Get('sync')
  @UseGuards(JwtAuthGuard)
  syncProgress(@CurrentUser() user: AuthenticatedUser): SyncProgress {
    return this.sync.progress(user.userId);
  }

  /**
   * Anade un juego por appId aunque no aparezca en la biblioteca que devuelve
   * Steam (tipico de prestamos de Family Sharing activos que la API no
   * siempre refleja). A diferencia del alta manual, si trae logros reales.
   */
  @Post('track')
  @UseGuards(JwtAuthGuard)
  trackGame(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: TrackSteamGameDto,
  ): Promise<SteamTrackGameResult> {
    return this.sync.trackAdditionalGame(user.userId, dto.input);
  }
}
