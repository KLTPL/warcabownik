import { ApiProperty } from "@nestjs/swagger";
import { IsString, Length } from "class-validator";

export class SendFriendRequestDto {
  // No user can have a blank or over-long name, so either is just "not found".
  @ApiProperty({ example: "WarcabowyMistrz", minLength: 1, maxLength: 50 })
  @IsString({ message: "UserNotFound" })
  @Length(1, 50, { message: "UserNotFound" })
  username!: string;
}
