import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { GoalsService } from '../../goals/goals.service';
import { PlatformSyncService } from '../platform-sync.service';
import { PlaystationAdapter } from './playstation.adapter';

@Injectable()
export class PlaystationSyncService extends PlatformSyncService {
  constructor(prisma: PrismaService, adapter: PlaystationAdapter, goals: GoalsService) {
    super(prisma, adapter, goals, {
      platformName: 'PlayStation',
      dataSource: 'PLAYSTATION_API',
      gameProvider: 'PLAYSTATION',
    });
  }
}
