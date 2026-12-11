import { IsIn, IsOptional, IsString, MaxLength, MinLength } from 'class-validator';
import type { RankingMetric } from '@gc/types';

export class FriendRequestDto {
  @IsString()
  @MinLength(3)
  @MaxLength(20)
  username!: string;
}

export class CreateCircleDto {
  @IsString()
  @MinLength(2)
  @MaxLength(40)
  name!: string;
}

export class AddCircleMemberDto {
  @IsString()
  @MinLength(3)
  @MaxLength(20)
  username!: string;
}

export const RANKING_METRICS = [
  'completedGames',
  'platinumGames',
  'achievementsUnlocked',
  'playtimeMinutes',
  'completedGoals',
  'averageCompletion',
] as const;

export class RankingQueryDto {
  @IsOptional()
  @IsIn(RANKING_METRICS)
  metric?: RankingMetric;
}
