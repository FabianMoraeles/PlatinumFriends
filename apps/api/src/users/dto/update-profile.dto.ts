import { IsBoolean, IsIn, IsOptional, IsString, MaxLength, MinLength, IsUrl } from 'class-validator';
import { THEME_KEYS, USERNAME_MAX_LENGTH, USERNAME_MIN_LENGTH } from '@gc/types';

export class UpdateProfileDto {
  @IsOptional()
  @IsString()
  @MinLength(USERNAME_MIN_LENGTH)
  @MaxLength(USERNAME_MAX_LENGTH)
  username?: string;

  @IsOptional()
  @IsString()
  @MinLength(1)
  @MaxLength(60)
  displayName?: string;

  @IsOptional()
  @IsString()
  @MaxLength(280)
  bio?: string | null;

  @IsOptional()
  @IsUrl({ protocols: ['https'], require_protocol: true })
  avatarUrl?: string | null;

  @IsOptional()
  @IsIn(THEME_KEYS)
  theme?: string;

  @IsOptional()
  @IsBoolean()
  completeOnboarding?: boolean;
}
