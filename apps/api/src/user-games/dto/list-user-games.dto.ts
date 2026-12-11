import { Transform, Type } from 'class-transformer';
import { IsBoolean, IsIn, IsInt, IsOptional, IsString, Max, MaxLength, Min } from 'class-validator';
import type { PlatformSlug } from '@gc/types';
import { PLATFORM_SLUGS } from './create-user-game.dto';

export class ListUserGamesDto {
  @IsOptional()
  @Transform(({ value }) => (value === 'true' ? true : value === 'false' ? false : value))
  @IsBoolean()
  completed?: boolean;

  @IsOptional()
  @IsIn(PLATFORM_SLUGS)
  platform?: PlatformSlug;

  @IsOptional()
  @IsString()
  @MaxLength(80)
  q?: string;

  @IsOptional()
  @IsIn(['recent', 'name', 'playtime', 'completion'])
  sort?: 'recent' | 'name' | 'playtime' | 'completion';

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  limit?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page?: number;
}
