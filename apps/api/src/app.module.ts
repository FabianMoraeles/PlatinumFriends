import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { ThrottlerModule } from '@nestjs/throttler';
import { UserThrottlerGuard } from './common/guards/user-throttler.guard';
import { HealthController } from './health/health.controller';
import { APP_GUARD } from '@nestjs/core';
import { ActivityModule } from './activity/activity.module';
import { AuthModule } from './auth/auth.module';
import { ChatModule } from './chat/chat.module';
import { GamedleModule } from './gamedle/gamedle.module';
import { GamesModule } from './games/games.module';
import { GoalPlanModule } from './goals/goal-plan.module';
import { GoalsModule } from './goals/goals.module';
import { PlaystationModule } from './integrations/playstation/playstation.module';
import { PrismaModule } from './prisma/prisma.module';
import { SocialModule } from './social/social.module';
import { StatsModule } from './stats/stats.module';
import { SteamModule } from './integrations/steam/steam.module';
import { UserGamesModule } from './user-games/user-games.module';
import { UsersModule } from './users/users.module';
import { loadEnv } from './config/env';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      // El .env vive en la raiz del monorepo y lo comparten web y api.
      envFilePath: ['.env', '../../.env'],
      validate: loadEnv,
    }),
    ThrottlerModule.forRoot([{ ttl: 60_000, limit: 240 }]),
    PrismaModule,
    AuthModule,
    UsersModule,
    GamesModule,
    UserGamesModule,
    GoalsModule,
    GoalPlanModule,
    StatsModule,
    SocialModule,
    ActivityModule,
    SteamModule,
    PlaystationModule,
    ChatModule,
    GamedleModule,
  ],
  controllers: [HealthController],
  providers: [{ provide: APP_GUARD, useClass: UserThrottlerGuard }],
})
export class AppModule {}
