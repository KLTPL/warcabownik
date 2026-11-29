import { Module } from "@nestjs/common";
import { FriendsController } from "./friends.controller";
import { FriendsService } from "./friends.service";
import { FriendBlocksService } from "./friend-blocks.service";

@Module({
  controllers: [FriendsController],
  providers: [FriendsService, FriendBlocksService],
})
export class FriendsModule {}
