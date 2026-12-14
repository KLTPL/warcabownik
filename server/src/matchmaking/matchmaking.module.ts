import { Module } from "@nestjs/common";
import { AuthModule } from "src/auth/auth.module";
import { GameModule } from "src/game/game.module";
import { PrismaModule } from "src/prisma/prisma.module";
import { MatchmakingGateway } from "./matchmaking.gateway";
import { MatchmakingQueue } from "./matchmaking-queue";
import { MatchmakingService } from "./matchmaking.service";

@Module({
  imports: [AuthModule, GameModule, PrismaModule],
  providers: [MatchmakingGateway, MatchmakingService, MatchmakingQueue],
})
export class MatchmakingModule {}
