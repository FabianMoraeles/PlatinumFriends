import { Module } from '@nestjs/common';
import { GamesModule } from '../games/games.module';
import { GoalsModule } from '../goals/goals.module';
import { UserGamesController } from './user-games.controller';
import { UserGamesService } from './user-games.service';

@Module({
  imports: [GamesModule, GoalsModule],
  controllers: [UserGamesController],
  providers: [UserGamesService],
  exports: [UserGamesService],
})
export class UserGamesModule {}
