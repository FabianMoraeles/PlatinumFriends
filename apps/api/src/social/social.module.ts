import { Module } from '@nestjs/common';
import { StatsModule } from '../stats/stats.module';
import { CirclesController } from './circles.controller';
import { CirclesService } from './circles.service';
import { FriendsController } from './friends.controller';
import { FriendsService } from './friends.service';

@Module({
  imports: [StatsModule],
  controllers: [FriendsController, CirclesController],
  providers: [FriendsService, CirclesService],
  exports: [FriendsService, CirclesService],
})
export class SocialModule {}
