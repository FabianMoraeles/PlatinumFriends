import { Body, Controller, Delete, Get, HttpCode, Post, UseGuards } from '@nestjs/common';
import type { PlaystationChallenge, PlaystationConnection, SyncProgress } from '@gc/types';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { JwtAuthGuard, type AuthenticatedUser } from '../../common/guards/jwt-auth.guard';
import { PlaystationChallengeDto, PlaystationConnectDto } from './dto/playstation.dto';
import { PlaystationService } from './playstation.service';
import { PlaystationSyncService } from './playstation-sync.service';

@Controller('integrations/playstation')
@UseGuards(JwtAuthGuard)
export class PlaystationController {
  constructor(
    private readonly playstation: PlaystationService,
    private readonly sync: PlaystationSyncService,
  ) {}

  @Get('status')
  status(@CurrentUser() user: AuthenticatedUser): Promise<PlaystationConnection> {
    return this.playstation.getConnection(user.userId);
  }

  /** Devuelve el codigo que hay que pegar en el "Acerca de mi" de PSN. */
  @Post('challenge')
  @HttpCode(200)
  challenge(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: PlaystationChallengeDto,
  ): Promise<PlaystationChallenge> {
    return this.playstation.createChallenge(user.userId, dto.onlineId);
  }

  /** Comprueba el codigo y vincula la cuenta. */
  @Post('connect')
  connect(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: PlaystationConnectDto,
  ): Promise<PlaystationConnection> {
    return this.playstation.connect(user.userId, dto.accountId);
  }

  @Delete('connect')
  disconnect(@CurrentUser() user: AuthenticatedUser): Promise<PlaystationConnection> {
    return this.playstation.unlink(user.userId);
  }

  /** Contesta enseguida; como va se pregunta con el GET. */
  @Post('sync')
  @HttpCode(202)
  startSync(@CurrentUser() user: AuthenticatedUser): Promise<SyncProgress> {
    return this.sync.start(user.userId);
  }

  @Get('sync')
  syncProgress(@CurrentUser() user: AuthenticatedUser): SyncProgress {
    return this.sync.progress(user.userId);
  }
}
