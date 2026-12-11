import { Controller, Get, Query } from '@nestjs/common';
import type { GameSummary, Platform } from '@gc/types';
import { SearchGamesDto } from './dto/search-games.dto';
import { GamesService } from './games.service';

@Controller()
export class GamesController {
  constructor(private readonly games: GamesService) {}

  /** El catalogo es publico: buscar un juego no requiere sesion. */
  @Get('platforms')
  platforms(): Promise<Platform[]> {
    return this.games.listPlatforms();
  }

  @Get('games/search')
  search(@Query() query: SearchGamesDto): Promise<GameSummary[]> {
    return this.games.search(query.q, query.limit);
  }
}
