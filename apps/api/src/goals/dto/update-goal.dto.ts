import { IsDateString, IsIn, IsOptional, IsString, MaxLength } from 'class-validator';
import type { GoalStatus } from '@gc/types';
import { GOAL_STATUSES } from './create-goal.dto';

export class UpdateGoalDto {
  @IsOptional()
  @IsIn(GOAL_STATUSES)
  status?: GoalStatus;

  @IsOptional()
  @IsDateString()
  targetDate?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  notes?: string | null;
}
