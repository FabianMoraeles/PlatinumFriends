import { Module } from '@nestjs/common';
import { GeminiModule } from '../integrations/gemini/gemini.module';
import { GoalsModule } from '../goals/goals.module';
import { UserGamesModule } from '../user-games/user-games.module';
import { ChatController } from './chat.controller';
import { ChatService } from './chat.service';

@Module({
  imports: [UserGamesModule, GoalsModule, GeminiModule],
  controllers: [ChatController],
  providers: [ChatService],
})
export class ChatModule {}
