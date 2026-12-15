import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  NotFoundException,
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
import { InviteSide } from "generated/prisma/enums";
import { JwtAuthGuard } from "src/auth/guards/jwt-auth.guard";
import { CurrentUser } from "src/auth/decorators/current-user.decorator";
import type { AuthUser } from "src/auth/auth.types";
import { GameInvitesService } from "./game-invites.service";
import {
  CreateGameInviteDto,
  timeControlOf,
} from "./dto/game-invite-requests.dto";
import {
  GameInviteDto,
  GameInviteListDto,
} from "./dto/game-invite-responses.dto";

// A malformed id in a shared link is just an invite that doesn't exist.
const inviteId = new ParseUUIDPipe({
  exceptionFactory: () => new NotFoundException("GameInviteNotFound"),
});

@ApiTags("Game invites")
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller("game-invites")
export class GameInvitesController {
  constructor(private readonly invites: GameInvitesService) {}

  @Post()
  @ApiOperation({
    summary: "Invite a friend to a game, or create an invite link",
    description:
      "Without friendId, anyone signed in who opens the link can accept. A new invite to a friend cancels your earlier pending one to them.",
  })
  @ApiResponse({ status: 201, type: GameInviteDto })
  @ApiResponse({ status: 403, description: "NotFriends" })
  @ApiResponse({ status: 404, description: "UserNotFound" })
  @ApiResponse({ status: 409, description: "UserBlocked" })
  create(
    @CurrentUser() user: AuthUser,
    @Body() dto: CreateGameInviteDto,
  ): Promise<GameInviteDto> {
    return this.invites.create(
      user.id,
      dto.friendId,
      dto.side ?? InviteSide.RANDOM,
      timeControlOf(dto),
    );
  }

  @Get("incoming")
  @ApiOperation({ summary: "List invites to the current user still open" })
  @ApiResponse({ status: 200, type: GameInviteListDto })
  listIncoming(@CurrentUser() user: AuthUser): Promise<GameInviteListDto> {
    return this.invites.listIncoming(user.id);
  }

  @Get(":id")
  @ApiOperation({
    summary: "Get an invite you sent, received or hold a link to",
  })
  @ApiResponse({ status: 200, type: GameInviteDto })
  @ApiResponse({ status: 404, description: "GameInviteNotFound" })
  get(
    @CurrentUser() user: AuthUser,
    @Param("id", inviteId) id: string,
  ): Promise<GameInviteDto> {
    return this.invites.get(user.id, id);
  }

  @Post(":id/accept")
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: "Accept an invite, starting the game" })
  @ApiResponse({ status: 200, type: GameInviteDto })
  @ApiResponse({ status: 400, description: "CannotAcceptOwnInvite" })
  @ApiResponse({ status: 404, description: "GameInviteNotFound" })
  @ApiResponse({ status: 409, description: "GameInviteNotPending" })
  @ApiResponse({ status: 410, description: "GameInviteExpired" })
  accept(
    @CurrentUser() user: AuthUser,
    @Param("id", inviteId) id: string,
  ): Promise<GameInviteDto> {
    return this.invites.accept(user.id, id);
  }

  @Post(":id/decline")
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: "Decline an invite sent to you" })
  @ApiResponse({ status: 204 })
  @ApiResponse({ status: 404, description: "GameInviteNotFound" })
  @ApiResponse({ status: 409, description: "GameInviteNotPending" })
  decline(
    @CurrentUser() user: AuthUser,
    @Param("id", inviteId) id: string,
  ): Promise<void> {
    return this.invites.decline(user.id, id);
  }

  @Delete(":id")
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: "Cancel an invite you sent" })
  @ApiResponse({ status: 204 })
  @ApiResponse({ status: 404, description: "GameInviteNotFound" })
  @ApiResponse({ status: 409, description: "GameInviteNotPending" })
  cancel(
    @CurrentUser() user: AuthUser,
    @Param("id", inviteId) id: string,
  ): Promise<void> {
    return this.invites.cancel(user.id, id);
  }
}
