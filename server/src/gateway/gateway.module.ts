import { Module } from "@nestjs/common";
import { GameGateway } from "./game/game.gateway";
import { GameModule } from "../game/game.module";
import { WsJwtGuard } from "src/auth/guards/ws-jwt-auth.guard";
import { AuthModule } from "src/auth/auth.module";
import { AiModule } from "src/ai/ai.module";
import { GamePresence } from "./game/game-presence";
import { GameClockWatcher } from "./game/game-clock-watcher";

@Module({
  imports: [GameModule, AuthModule, AiModule],
  providers: [GameGateway, WsJwtGuard, GamePresence, GameClockWatcher],
})
export class GatewayModule {}
