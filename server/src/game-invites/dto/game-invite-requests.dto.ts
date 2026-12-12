import { ApiPropertyOptional } from "@nestjs/swagger";
import { IsEnum, IsOptional, IsUUID } from "class-validator";
import { InviteSide } from "generated/prisma/enums";

export class CreateGameInviteDto {
  @ApiPropertyOptional({
    description: "Friend to invite. Omit to create a link anyone can accept.",
  })
  @IsOptional()
  // Not a user id, so not a friend either.
  @IsUUID("all", { message: "NotFriends" })
  friendId?: string;

  @ApiPropertyOptional({
    enum: InviteSide,
    enumName: "InviteSide",
    default: InviteSide.RANDOM,
    description: "Side the sender plays; RANDOM is decided on accept.",
  })
  @IsOptional()
  @IsEnum(InviteSide, { message: "InvalidSide" })
  side?: InviteSide;
}
