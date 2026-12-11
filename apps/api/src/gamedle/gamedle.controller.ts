import { Body, Controller, Get, Post, UseGuards } from '@nestjs/common';
import type { GamedleGuessResult, GamedleState } from '@gc/types';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { GamedleGuessDto } from './dto/gamedle-guess.dto';
import { GamedleService } from './gamedle.service';

@Controller('gamedle')
@UseGuards(JwtAuthGuard)
export class GamedleController {
  constructor(private readonly gamedle: GamedleService) {}

  @Get('state')
  state(): GamedleState {
    return this.gamedle.getState();
  }

  @Post('guess')
  guess(@Body() dto: GamedleGuessDto): Promise<GamedleGuessResult> {
    return this.gamedle.guess(dto.guess, dto.attemptNumber);
  }
}
