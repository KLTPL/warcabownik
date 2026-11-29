import { ApiProperty } from "@nestjs/swagger";

export class MeDto {
  @ApiProperty()
  id!: string;

  @ApiProperty({ example: "WarcabowyMistrz" })
  username!: string;

  @ApiProperty({ example: "contact@example.com" })
  email!: string;
}
