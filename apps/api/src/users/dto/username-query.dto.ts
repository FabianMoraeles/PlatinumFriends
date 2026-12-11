import { IsString, MaxLength, MinLength } from 'class-validator';

export class UsernameQueryDto {
  @IsString()
  @MinLength(1)
  @MaxLength(40)
  username!: string;
}
