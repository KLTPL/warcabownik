import { Module } from "@nestjs/common";
import { AuthModule } from "src/auth/auth.module";
import { FriendsModule } from "src/friends/friends.module";
import { GameModule } from "src/game/game.module";
import { GameInvitesController } from "./game-invites.controller";
import { GameInvitesService } from "./game-invites.service";

@Module({
  imports: [AuthModule, FriendsModule, GameModule],
  controllers: [GameInvitesController],
  providers: [GameInvitesService],
})
export class GameInvitesModule {}
