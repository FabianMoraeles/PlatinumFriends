import { IsString, MaxLength, MinLength } from 'class-validator';

export class TrackSteamGameDto {
  @IsString()
  @MinLength(1)
  @MaxLength(300)
  input!: string;
}
