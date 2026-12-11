import { Module } from '@nestjs/common';
import { StatsModule } from '../stats/stats.module';
import { UserGamesModule } from '../user-games/user-games.module';
import { UsersController } from './users.controller';
import { UsersService } from './users.service';

@Module({
  imports: [StatsModule, UserGamesModule],
  controllers: [UsersController],
  providers: [UsersService],
  exports: [UsersService],
})
export class UsersModule {}
