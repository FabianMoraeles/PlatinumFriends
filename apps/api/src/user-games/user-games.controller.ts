import { Body, Controller, Delete, Get, HttpCode, HttpStatus, Param, Patch, Post, Query, UseGuards } from '@nestjs/common';
import type { Paginated, UserGameDetail, UserGameSummary } from '@gc/types';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { JwtAuthGuard, type AuthenticatedUser } from '../common/guards/jwt-auth.guard';
import { CreateUserGameDto } from './dto/create-user-game.dto';
import { ListUserGamesDto } from './dto/list-user-games.dto';
import { UpdateUserGameDto } from './dto/update-user-game.dto';
import { UserGamesService } from './user-games.service';

@Controller('user-games')
export class UserGamesController {
  constructor(private readonly userGames: UserGamesService) {}

  @Get()
  @UseGuards(JwtAuthGuard)
  listMine(
    @CurrentUser() user: AuthenticatedUser,
    @Query() filters: ListUserGamesDto,
  ): Promise<Paginated<UserGameSummary>> {
    return this.userGames.listForUser(user.userId, filters);
  }

  @Post()
  @UseGuards(JwtAuthGuard)
  create(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: CreateUserGameDto,
  ): Promise<UserGameSummary> {
    return this.userGames.create(user.userId, dto);
  }

  @Get(':id')
  detail(@Param('id') id: string): Promise<UserGameDetail> {
    return this.userGames.findDetail(id, null);
  }

  @Patch(':id')
  @UseGuards(JwtAuthGuard)
  update(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') id: string,
    @Body() dto: UpdateUserGameDto,
  ): Promise<UserGameSummary> {
    return this.userGames.update(user.userId, id, dto);
  }

  @Delete(':id')
  @UseGuards(JwtAuthGuard)
  @HttpCode(HttpStatus.NO_CONTENT)
  remove(@CurrentUser() user: AuthenticatedUser, @Param('id') id: string): Promise<void> {
    return this.userGames.remove(user.userId, id);
  }
}
