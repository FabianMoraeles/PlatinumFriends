import { Module } from '@nestjs/common';
import { GoalsModule } from '../../goals/goals.module';
import { PlaystationAdapter } from './playstation.adapter';
import { PlaystationController } from './playstation.controller';
import { PlaystationService } from './playstation.service';
import { PlaystationSyncService } from './playstation-sync.service';
import { PsnAuth } from './psn-auth';
import { PsnClient } from './psn.client';

/**
 * Todo lo que sabe de PlayStation vive aqui dentro. La API no es oficial: si
 * Sony la rompe, se rompe este modulo y nada mas.
 */
@Module({
  imports: [GoalsModule],
  controllers: [PlaystationController],
  providers: [PsnAuth, PsnClient, PlaystationAdapter, PlaystationService, PlaystationSyncService],
})
export class PlaystationModule {}
