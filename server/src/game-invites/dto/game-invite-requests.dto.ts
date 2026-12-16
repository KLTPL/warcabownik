import { ApiPropertyOptional } from "@nestjs/swagger";
import {
  IsEnum,
  IsInt,
  IsOptional,
  IsUUID,
  Max,
  Min,
  ValidateIf,
} from "class-validator";
import type { TimeControl } from "@warcabownik/shared";
import { InviteSide } from "generated/prisma/enums";
import {
  CLOCK_INCREMENT_MAX_MS,
  CLOCK_INITIAL_MAX_MS,
  CLOCK_INITIAL_MIN_MS,
} from "src/game/game.constants";

const INVALID = { message: "InvalidTimeControl" };

// Both clock fields or neither. Flat rather than a nested DTO: Nest prefixes
// nested validation messages with the property path, which would turn the
// error code into "timeControl.InvalidTimeControl".
const isTimed = (dto: CreateGameInviteDto) =>
  dto.clockInitialMs !== undefined || dto.clockIncrementMs !== undefined;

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

  @ApiPropertyOptional({
    minimum: CLOCK_INITIAL_MIN_MS,
    maximum: CLOCK_INITIAL_MAX_MS,
    description:
      "Time per player in ms. Send with clockIncrementMs, or neither for an untimed game.",
  })
  @ValidateIf(isTimed)
  @IsInt(INVALID)
  @Min(CLOCK_INITIAL_MIN_MS, INVALID)
  @Max(CLOCK_INITIAL_MAX_MS, INVALID)
  clockInitialMs?: number;

  @ApiPropertyOptional({
    minimum: 0,
    maximum: CLOCK_INCREMENT_MAX_MS,
    description: "Time added after each turn, in ms.",
  })
  @ValidateIf(isTimed)
  @IsInt(INVALID)
  @Min(0, INVALID)
  @Max(CLOCK_INCREMENT_MAX_MS, INVALID)
  clockIncrementMs?: number;
}

/** The invite's clock; null for an untimed game. */
export function timeControlOf(dto: CreateGameInviteDto): TimeControl | null {
  if (dto.clockInitialMs === undefined || dto.clockIncrementMs === undefined) {
    return null;
  }
  return { initialMs: dto.clockInitialMs, incrementMs: dto.clockIncrementMs };
}
