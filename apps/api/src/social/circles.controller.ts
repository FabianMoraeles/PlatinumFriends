import { Body, Controller, Delete, Get, HttpCode, HttpStatus, Param, Post, Query, UseGuards } from '@nestjs/common';
import type { CircleDetail, CircleSummary, Rankings } from '@gc/types';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { JwtAuthGuard, type AuthenticatedUser } from '../common/guards/jwt-auth.guard';
import { AddCircleMemberDto, CreateCircleDto, RankingQueryDto } from './dto/social.dto';
import { CirclesService } from './circles.service';

@Controller('circles')
@UseGuards(JwtAuthGuard)
export class CirclesController {
  constructor(private readonly circles: CirclesService) {}

  @Get()
  list(@CurrentUser() user: AuthenticatedUser): Promise<CircleSummary[]> {
    return this.circles.listForUser(user.userId);
  }

  @Post()
  create(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: CreateCircleDto,
  ): Promise<CircleSummary> {
    return this.circles.create(user.userId, dto.name);
  }

  @Get(':id')
  detail(@CurrentUser() user: AuthenticatedUser, @Param('id') id: string): Promise<CircleDetail> {
    return this.circles.detail(user.userId, id);
  }

  @Get(':id/rankings')
  rankings(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') id: string,
    @Query() query: RankingQueryDto,
  ): Promise<Rankings> {
    return this.circles.rankings(user.userId, id, query.metric ?? 'completedGames');
  }

  @Post(':id/members')
  addMember(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') id: string,
    @Body() dto: AddCircleMemberDto,
  ): Promise<CircleDetail> {
    return this.circles.addMember(user.userId, id, dto.username);
  }

  @Delete(':id/members/:userId')
  @HttpCode(HttpStatus.NO_CONTENT)
  removeMember(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') id: string,
    @Param('userId') targetUserId: string,
  ): Promise<void> {
    return this.circles.removeMember(user.userId, id, targetUserId);
  }
}
