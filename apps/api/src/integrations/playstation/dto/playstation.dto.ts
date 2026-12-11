import { Transform } from 'class-transformer';
import { Matches } from 'class-validator';

export class PlaystationChallengeDto {
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @Matches(/^[a-zA-Z0-9_-]{3,16}$/, {
    message: 'Ese no parece un ID de PSN: son de 3 a 16 letras, numeros, guiones o guiones bajos',
  })
  onlineId!: string;
}

export class PlaystationConnectDto {
  @Matches(/^\d{1,20}$/, { message: 'La cuenta de PlayStation no es valida' })
  accountId!: string;
}
