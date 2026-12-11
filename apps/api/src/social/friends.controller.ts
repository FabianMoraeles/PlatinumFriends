import { Body, Controller, Delete, Get, HttpCode, HttpStatus, Param, Post, UseGuards } from '@nestjs/common';
import type { FriendEdge, FriendsOverview } from '@gc/types';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { JwtAuthGuard, type AuthenticatedUser } from '../common/guards/jwt-auth.guard';
import { FriendRequestDto } from './dto/social.dto';
import { FriendsService } from './friends.service';

@Controller('friends')
@UseGuards(JwtAuthGuard)
export class FriendsController {
  constructor(private readonly friends: FriendsService) {}

  @Get()
  overview(@CurrentUser() user: AuthenticatedUser): Promise<FriendsOverview> {
    return this.friends.overview(user.userId);
  }

  @Post('request')
  request(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: FriendRequestDto,
  ): Promise<FriendEdge> {
    return this.friends.request(user.userId, dto.username);
  }

  @Post(':id/accept')
  accept(@CurrentUser() user: AuthenticatedUser, @Param('id') id: string): Promise<FriendEdge> {
    return this.friends.accept(user.userId, id);
  }

  /** Rechazar, cancelar o eliminar: los tres borran la relacion. */
  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  remove(@CurrentUser() user: AuthenticatedUser, @Param('id') id: string): Promise<void> {
    return this.friends.remove(user.userId, id);
  }
}
