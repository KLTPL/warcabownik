import { ApiProperty } from "@nestjs/swagger";
import { InviteSide } from "generated/prisma/enums";
import { PublicUserDto } from "src/friends/dto/friends-responses.dto";

/** The stored status, plus EXPIRED for a pending invite past `expiresAt`. */
export enum InviteStatus {
  PENDING = "PENDING",
  ACCEPTED = "ACCEPTED",
  DECLINED = "DECLINED",
  CANCELLED = "CANCELLED",
  EXPIRED = "EXPIRED",
}

export class GameInviteDto {
  @ApiProperty()
  id!: string;

  @ApiProperty({ type: PublicUserDto })
  sender!: PublicUserDto;

  @ApiProperty({
    type: PublicUserDto,
    nullable: true,
    description: "The invited friend; null for a link anyone may accept",
  })
  recipient!: PublicUserDto | null;

  @ApiProperty({
    enum: InviteSide,
    enumName: "InviteSide",
    description: "Side the sender plays; RANDOM is decided on accept",
  })
  senderSide!: InviteSide;

  @ApiProperty({ enum: InviteStatus, enumName: "GameInviteStatus" })
  status!: InviteStatus;

  @ApiProperty({
    type: String,
    nullable: true,
    description: "The game created on accept",
  })
  gameId!: string | null;

  @ApiProperty()
  expiresAt!: Date;

  @ApiProperty()
  createdAt!: Date;
}

export class GameInviteListDto {
  @ApiProperty({ type: [GameInviteDto] })
  invites!: GameInviteDto[];
}
