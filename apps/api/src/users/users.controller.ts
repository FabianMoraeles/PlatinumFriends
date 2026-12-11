import { Body, Controller, Get, Param, Patch, Query, UseGuards } from '@nestjs/common';
import type {
  ComparisonResult,
  CurrentUser as CurrentUserDto,
  Paginated,
  PublicUser,
  UserGameSummary,
  UserInsights,
  UsernameAvailability,
  UserStats,
} from '@gc/types';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { JwtAuthGuard, type AuthenticatedUser } from '../common/guards/jwt-auth.guard';
import { UpdateProfileDto } from './dto/update-profile.dto';
import { UsernameQueryDto } from './dto/username-query.dto';
import { UsersService } from './users.service';
import { InsightsDto } from '../stats/dto/insights.dto';
import { StatsService } from '../stats/stats.service';
import { UserGamesService } from '../user-games/user-games.service';
import { ListUserGamesDto } from '../user-games/dto/list-user-games.dto';

@Controller('users')
export class UsersController {
  constructor(
    private readonly users: UsersService,
    private readonly userGames: UserGamesService,
    private readonly stats: StatsService,
  ) {}

  @Get('me')
  @UseGuards(JwtAuthGuard)
  me(@CurrentUser() user: AuthenticatedUser): Promise<CurrentUserDto> {
    return this.users.findCurrentById(user.userId);
  }

  @Patch('me')
  @UseGuards(JwtAuthGuard)
  updateMe(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: UpdateProfileDto,
  ): Promise<CurrentUserDto> {
    return this.users.updateProfile(user.userId, dto);
  }

  @Get('username-available')
  @UseGuards(JwtAuthGuard)
  usernameAvailable(
    @CurrentUser() user: AuthenticatedUser,
    @Query() query: UsernameQueryDto,
  ): Promise<UsernameAvailability> {
    return this.users.checkUsernameAvailability(query.username, user.userId);
  }

  /** Comparacion con otro perfil (seccion 16 de la propuesta). */
  @Get('me/compare/:username')
  @UseGuards(JwtAuthGuard)
  compare(
    @CurrentUser() user: AuthenticatedUser,
    @Param('username') username: string,
  ): Promise<ComparisonResult> {
    return this.stats.compare(user.userId, username);
  }

  /** Estadisticas personales: solo las ve su dueno. */
  @Get('me/insights')
  @UseGuards(JwtAuthGuard)
  insights(
    @CurrentUser() user: AuthenticatedUser,
    @Query() filters: InsightsDto,
  ): Promise<UserInsights> {
    return this.stats.insightsFor(user.userId, filters);
  }

  // Perfiles publicos: van al final para no capturar las rutas anteriores.
  @Get(':username')
  publicProfile(@Param('username') username: string): Promise<PublicUser> {
    return this.users.findPublicByUsername(username);
  }

  @Get(':username/stats')
  async publicStats(@Param('username') username: string): Promise<UserStats> {
    const profile = await this.users.findPublicByUsername(username);
    return this.userGames.statsFor(profile.id);
  }

  @Get(':username/games')
  async publicGames(
    @Param('username') username: string,
    @Query() filters: ListUserGamesDto,
  ): Promise<Paginated<UserGameSummary>> {
    const profile = await this.users.findPublicByUsername(username);
    return this.userGames.listForUser(profile.id, filters);
  }
}
