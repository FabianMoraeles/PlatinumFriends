import { Controller, Get, Param, Query, UseGuards } from '@nestjs/common';
import type { ActivityEvent } from '@gc/types';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { JwtAuthGuard, type AuthenticatedUser } from '../common/guards/jwt-auth.guard';
import { ActivityService } from './activity.service';

@Controller('activity')
export class ActivityController {
  constructor(private readonly activity: ActivityService) {}

  /** Feed propio y de los amigos. */
  @Get('feed')
  @UseGuards(JwtAuthGuard)
  feed(
    @CurrentUser() user: AuthenticatedUser,
    @Query('limit') limit?: string,
  ): Promise<ActivityEvent[]> {
    return this.activity.feedFor(user.userId, limit ? Number(limit) : undefined);
  }

  /** Actividad publica de un perfil. */
  @Get('user/:username')
  forUser(@Param('username') username: string): Promise<ActivityEvent[]> {
    return this.activity.forUser(username);
  }
}
