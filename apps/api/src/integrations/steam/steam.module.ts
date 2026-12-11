import { Module } from '@nestjs/common';
import { GoalsModule } from '../../goals/goals.module';
import { SteamAdapter } from './steam.adapter';
import { SteamClient } from './steam.client';
import { SteamController } from './steam.controller';
import { SteamService } from './steam.service';
import { SteamSyncService } from './steam-sync.service';

/**
 * Todo lo que sabe de Steam vive aqui dentro. Fuera de este modulo nadie
 * conoce appids ni la Steam Web API.
 */
@Module({
  imports: [GoalsModule],
  controllers: [SteamController],
  providers: [SteamClient, SteamAdapter, SteamService, SteamSyncService],
  exports: [SteamService, SteamSyncService, SteamAdapter],
})
export class SteamModule {}
