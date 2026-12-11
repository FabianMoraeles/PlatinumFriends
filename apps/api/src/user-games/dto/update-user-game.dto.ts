import { Type } from 'class-transformer';
import { IsBoolean, IsDateString, IsIn, IsInt, IsOptional, IsString, MaxLength, Min } from 'class-validator';
import type { CompletionType } from '@gc/types';
import { COMPLETION_TYPES } from './create-user-game.dto';

export class UpdateUserGameDto {
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  playtimeMinutes?: number;

  @IsOptional()
  @IsBoolean()
  completed?: boolean;

  @IsOptional()
  @IsDateString()
  completedAt?: string | null;

  @IsOptional()
  @IsIn(COMPLETION_TYPES)
  completionType?: CompletionType | null;

  @IsOptional()
  @IsString()
  @MaxLength(200)
  completionCriteria?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  notes?: string | null;
}
