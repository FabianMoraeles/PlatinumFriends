import { Module } from '@nestjs/common';
import { GeminiModule } from '../integrations/gemini/gemini.module';
import { UserGamesModule } from '../user-games/user-games.module';
import { GoalPlanController } from './goal-plan.controller';
import { GoalPlanService } from './goal-plan.service';
import { GoalsModule } from './goals.module';

/**
 * Separado de GoalsModule para no crear un ciclo: UserGamesModule ya importa
 * GoalsModule (para cerrar metas al completar un juego), asi que la
 * generacion del plan -que necesita ambos- vive un nivel por encima, igual
 * que ChatModule.
 */
@Module({
  imports: [GoalsModule, UserGamesModule, GeminiModule],
  controllers: [GoalPlanController],
  providers: [GoalPlanService],
})
export class GoalPlanModule {}
