import { Module } from "@nestjs/common";
import { AppController } from "./app.controller";
import { PrismaModule } from "./prisma/prisma.module";
import { ConfigModule } from "@nestjs/config";
import { AuthModule } from "./auth/auth.module";
import { UserModule } from "./user/user.module";
import { GatewayModule } from "./gateway/gateway.module";
import { FriendsModule } from "./friends/friends.module";
import { GameInvitesModule } from "./game-invites/game-invites.module";
import { MatchmakingModule } from "./matchmaking/matchmaking.module";

@Module({
  imports: [
    ConfigModule.forRoot(),
    PrismaModule,
    AuthModule,
    UserModule,
    GatewayModule,
    FriendsModule,
    GameInvitesModule,
    MatchmakingModule,
  ],
  controllers: [AppController],
})
export class AppModule {}
