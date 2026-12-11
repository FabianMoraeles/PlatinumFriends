import { Module } from '@nestjs/common';
import { SteamModule } from '../integrations/steam/steam.module';
import { GamedleController } from './gamedle.controller';
import { GamedleService } from './gamedle.service';

@Module({
  imports: [SteamModule],
  controllers: [GamedleController],
  providers: [GamedleService],
})
export class GamedleModule {}
