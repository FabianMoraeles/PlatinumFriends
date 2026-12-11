import { IsIn, IsOptional, IsTimeZone, Matches } from 'class-validator';
import type { InsightsPeriod, InsightsStatus, PlatformSlug } from '@gc/types';
import { PLATFORM_SLUGS } from '../../user-games/dto/create-user-game.dto';

export class InsightsDto {
  @IsOptional()
  @Matches(/^(all|30d|90d|12m|20\d{2})$/)
  period?: InsightsPeriod;

  @IsOptional()
  @IsIn(PLATFORM_SLUGS)
  platform?: PlatformSlug;

  @IsOptional()
  @IsIn(['completed', 'in_progress', 'not_started'])
  status?: InsightsStatus;

  @IsOptional()
  @IsTimeZone()
  timeZone?: string;
}
