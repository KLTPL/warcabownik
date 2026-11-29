import { ApiProperty } from "@nestjs/swagger";

/** How the current user relates to another user. */
export enum RelationStatus {
  SELF = "SELF",
  NONE = "NONE",
  FRIENDS = "FRIENDS",
  /** The current user sent a request that is still pending. */
  OUTGOING = "OUTGOING",
  /** The other user sent a request that is still pending. */
  INCOMING = "INCOMING",
  /** The current user blocked the other user. */
  BLOCKED = "BLOCKED",
}

/** What anyone may see about another user: never the email. */
export class PublicUserDto {
  @ApiProperty()
  id!: string;

  @ApiProperty({ example: "WarcabowyMistrz" })
  username!: string;
}

export class FriendDto {
  @ApiProperty({ type: PublicUserDto })
  user!: PublicUserDto;

  @ApiProperty({ description: "When the friendship was accepted" })
  since!: Date;
}

export class FriendListDto {
  @ApiProperty({ type: [FriendDto] })
  friends!: FriendDto[];
}

export class FriendRequestDto {
  @ApiProperty()
  id!: string;

  @ApiProperty({
    type: PublicUserDto,
    description: "The other party: the sender if incoming, else the recipient",
  })
  user!: PublicUserDto;

  @ApiProperty()
  createdAt!: Date;
}

export class FriendRequestsDto {
  @ApiProperty({ type: [FriendRequestDto] })
  incoming!: FriendRequestDto[];

  @ApiProperty({ type: [FriendRequestDto] })
  outgoing!: FriendRequestDto[];
}

export class BlockedUserDto {
  @ApiProperty({ type: PublicUserDto })
  user!: PublicUserDto;

  @ApiProperty()
  blockedAt!: Date;
}

export class BlockedUserListDto {
  @ApiProperty({ type: [BlockedUserDto] })
  users!: BlockedUserDto[];
}

export class UserRelationDto {
  @ApiProperty({ type: PublicUserDto })
  user!: PublicUserDto;

  @ApiProperty({ enum: RelationStatus, enumName: "RelationStatus" })
  status!: RelationStatus;
}
