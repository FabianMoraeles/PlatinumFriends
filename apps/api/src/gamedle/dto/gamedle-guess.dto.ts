import { Type } from 'class-transformer';
import { IsInt, IsString, Max, Min, MinLength } from 'class-validator';
import { GAMEDLE_MAX_GUESSES } from '../gamedle.service';

export class GamedleGuessDto {
  @IsString()
  @MinLength(1)
  guess!: string;

  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(GAMEDLE_MAX_GUESSES)
  attemptNumber!: number;
}
