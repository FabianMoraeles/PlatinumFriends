import { IsDateString, IsIn, IsOptional, IsString, MaxLength } from 'class-validator';
import type { GoalStatus } from '@gc/types';

export const GOAL_STATUSES = [
  'PLANNED',
  'IN_PROGRESS',
  'PAUSED',
  'COMPLETED',
  'ABANDONED',
] as const;

export class CreateGoalDto {
  @IsString()
  userGameId!: string;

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
