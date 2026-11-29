import { Module } from "@nestjs/common";
import { FriendsController } from "./friends.controller";
import { FriendsService } from "./friends.service";
import { FriendBlocksService } from "./friend-blocks.service";
import { FriendsGateway } from "./friends.gateway";
import { AuthModule } from "src/auth/auth.module";

@Module({
  imports: [AuthModule],
  controllers: [FriendsController],
  providers: [FriendsService, FriendBlocksService, FriendsGateway],
})
export class FriendsModule {}
