import { Body, Controller, Param, Patch, Post, UseGuards } from '@nestjs/common';
import type { Goal } from '@gc/types';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { JwtAuthGuard, type AuthenticatedUser } from '../common/guards/jwt-auth.guard';
import { GeneratePlanDto } from './dto/generate-plan.dto';
import { TogglePlanStepDto } from './dto/toggle-plan-step.dto';
import { GoalPlanService } from './goal-plan.service';

@Controller('goals')
@UseGuards(JwtAuthGuard)
export class GoalPlanController {
  constructor(private readonly plan: GoalPlanService) {}

  @Post('plan')
  generate(@CurrentUser() user: AuthenticatedUser, @Body() dto: GeneratePlanDto): Promise<Goal> {
    return this.plan.generate(user.userId, dto.userGameId);
  }

  @Patch('steps/:stepId')
  toggleStep(
    @CurrentUser() user: AuthenticatedUser,
    @Param('stepId') stepId: string,
    @Body() dto: TogglePlanStepDto,
  ): Promise<Goal> {
    return this.plan.toggleStep(user.userId, stepId, dto.done);
  }
}
