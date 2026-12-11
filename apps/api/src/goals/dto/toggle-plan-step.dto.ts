import { IsBoolean } from 'class-validator';

export class TogglePlanStepDto {
  @IsBoolean()
  done!: boolean;
}
