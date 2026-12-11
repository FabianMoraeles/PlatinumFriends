import { IsIn, IsOptional, IsString, IsUrl, MaxLength, MinLength } from 'class-validator';

/**
 * Perfil normalizado que envia el servidor de Next.js tras el OAuth de Discord.
 * El backend nunca habla con Discord directamente en este flujo.
 */
export class OAuthLoginDto {
  @IsIn(['discord'])
  provider!: 'discord';

  @IsString()
  @MinLength(1)
  @MaxLength(64)
  providerAccountId!: string;

  @IsString()
  @MinLength(1)
  @MaxLength(120)
  displayName!: string;

  @IsOptional()
  @IsString()
  @MaxLength(120)
  providerUsername?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(320)
  email?: string | null;

  @IsOptional()
  @IsUrl({ protocols: ['https'], require_protocol: true })
  avatarUrl?: string | null;
}
