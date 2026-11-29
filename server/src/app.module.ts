import { Module } from "@nestjs/common";
import { AppController } from "./app.controller";
import { PrismaModule } from "./prisma/prisma.module";
import { ConfigModule } from "@nestjs/config";
import { AuthModule } from "./auth/auth.module";
import { UserModule } from "./user/user.module";
import { GatewayModule } from "./gateway/gateway.module";
import { FriendsModule } from "./friends/friends.module";

@Module({
  imports: [
    ConfigModule.forRoot(),
    PrismaModule,
    AuthModule,
    UserModule,
    GatewayModule,
    FriendsModule,
  ],
  controllers: [AppController],
})
export class AppModule {}
