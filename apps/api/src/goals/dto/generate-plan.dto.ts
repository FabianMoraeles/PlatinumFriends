import { IsString } from 'class-validator';

export class GeneratePlanDto {
  @IsString()
  userGameId!: string;
}
