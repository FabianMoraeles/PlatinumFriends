import { Type } from 'class-transformer';
import {
  IsBoolean,
  IsDateString,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';
import type { CompletionType, PlatformSlug } from '@gc/types';

export const PLATFORM_SLUGS = ['steam', 'playstation', 'xbox', 'nintendo', 'pc', 'other'] as const;
export const COMPLETION_TYPES = ['STORY', 'PLATFORM_100_PERCENT', 'PLATINUM', 'CUSTOM'] as const;

export class CreateUserGameDto {
  @IsOptional()
  @IsString()
  gameId?: string;

  @IsOptional()
  @IsString()
  @MinLength(1)
  @MaxLength(160)
  gameName?: string;

  @IsIn(PLATFORM_SLUGS)
  platformSlug!: PlatformSlug;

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

  /** Nintendo y el registro manual dejan que el usuario defina que es completar. */
  @IsOptional()
  @IsString()
  @MaxLength(200)
  completionCriteria?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  notes?: string | null;
}
