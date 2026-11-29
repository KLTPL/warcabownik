import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Post,
  UseGuards,
} from "@nestjs/common";
import {
  ApiBearerAuth,
  ApiOperation,
  ApiResponse,
  ApiTags,
} from "@nestjs/swagger";
import { JwtAuthGuard } from "src/auth/guards/jwt-auth.guard";
import { CurrentUser } from "src/auth/decorators/current-user.decorator";
import type { AuthUser } from "src/auth/auth.types";
import { FriendsService } from "./friends.service";
import { FriendBlocksService } from "./friend-blocks.service";
import { SendFriendRequestDto } from "./dto/friends-requests.dto";
import {
  BlockedUserListDto,
  FriendDto,
  FriendListDto,
  FriendRequestsDto,
  UserRelationDto,
} from "./dto/friends-responses.dto";

@ApiTags("Friends")
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller("friends")
export class FriendsController {
  constructor(
    private readonly friends: FriendsService,
    private readonly blocks: FriendBlocksService,
  ) {}

  @Get()
  @ApiOperation({ summary: "List the current user's friends" })
  @ApiResponse({ status: 200, type: FriendListDto })
  list(@CurrentUser() user: AuthUser): Promise<FriendListDto> {
    return this.friends.listFriends(user.id);
  }

  @Get("requests")
  @ApiOperation({ summary: "List pending friend requests, both directions" })
  @ApiResponse({ status: 200, type: FriendRequestsDto })
  listRequests(@CurrentUser() user: AuthUser): Promise<FriendRequestsDto> {
    return this.friends.listRequests(user.id);
  }

  @Post("requests")
  @ApiOperation({
    summary: "Send a friend request by username",
    description:
      "Accepts the other user's request instead if they already sent one.",
  })
  @ApiResponse({ status: 201, type: UserRelationDto })
  @ApiResponse({ status: 400, description: "CannotFriendSelf" })
  @ApiResponse({ status: 404, description: "UserNotFound" })
  @ApiResponse({
    status: 409,
    description: "FriendRequestAlreadySent | AlreadyFriends | UserBlocked",
  })
  sendRequest(
    @CurrentUser() user: AuthUser,
    @Body() dto: SendFriendRequestDto,
  ): Promise<UserRelationDto> {
    return this.friends.sendRequest(user.id, dto.username.trim());
  }

  @Post("requests/:id/accept")
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: "Accept a friend request sent to the current user" })
  @ApiResponse({ status: 200, type: FriendDto })
  @ApiResponse({ status: 404, description: "FriendRequestNotFound" })
  acceptRequest(
    @CurrentUser() user: AuthUser,
    @Param("id", new ParseUUIDPipe()) id: string,
  ): Promise<FriendDto> {
    return this.friends.acceptRequest(user.id, id);
  }

  @Delete("requests/:id")
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: "Decline a received or cancel a sent request" })
  @ApiResponse({ status: 204 })
  @ApiResponse({ status: 404, description: "FriendRequestNotFound" })
  deleteRequest(
    @CurrentUser() user: AuthUser,
    @Param("id", new ParseUUIDPipe()) id: string,
  ): Promise<void> {
    return this.friends.deleteRequest(user.id, id);
  }

  @Get("users/:username")
  @ApiOperation({
    summary: "Look up a user by username, with their relation to you",
  })
  @ApiResponse({ status: 200, type: UserRelationDto })
  @ApiResponse({ status: 404, description: "UserNotFound" })
  lookup(
    @CurrentUser() user: AuthUser,
    @Param("username") username: string,
  ): Promise<UserRelationDto> {
    return this.friends.lookup(user.id, username);
  }

  @Get("blocks")
  @ApiOperation({ summary: "List users the current user blocked" })
  @ApiResponse({ status: 200, type: BlockedUserListDto })
  listBlocks(@CurrentUser() user: AuthUser): Promise<BlockedUserListDto> {
    return this.blocks.list(user.id);
  }

  @Post("blocks/:userId")
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({
    summary: "Block a user, ending any friendship or pending request",
  })
  @ApiResponse({ status: 204 })
  @ApiResponse({ status: 400, description: "CannotBlockSelf" })
  @ApiResponse({ status: 404, description: "UserNotFound" })
  block(
    @CurrentUser() user: AuthUser,
    @Param("userId", new ParseUUIDPipe()) userId: string,
  ): Promise<void> {
    return this.blocks.block(user.id, userId);
  }

  @Delete("blocks/:userId")
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: "Unblock a user" })
  @ApiResponse({ status: 204 })
  @ApiResponse({ status: 404, description: "BlockNotFound" })
  unblock(
    @CurrentUser() user: AuthUser,
    @Param("userId", new ParseUUIDPipe()) userId: string,
  ): Promise<void> {
    return this.blocks.unblock(user.id, userId);
  }

  @Delete(":userId")
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: "Remove a friend" })
  @ApiResponse({ status: 204 })
  @ApiResponse({ status: 404, description: "FriendNotFound" })
  remove(
    @CurrentUser() user: AuthUser,
    @Param("userId", new ParseUUIDPipe()) userId: string,
  ): Promise<void> {
    return this.friends.removeFriend(user.id, userId);
  }
}
