import { Controller, Get, UseGuards } from "@nestjs/common";
import {
  ApiBearerAuth,
  ApiOperation,
  ApiResponse,
  ApiTags,
} from "@nestjs/swagger";
import { JwtAuthGuard } from "src/auth/guards/jwt-auth.guard";
import { CurrentUser } from "src/auth/decorators/current-user.decorator";
import type { AuthUser } from "src/auth/auth.types";
import { UserService } from "./user.service";
import { MeDto } from "./dto/me.dto";

@ApiTags("User")
@ApiBearerAuth()
@Controller("user")
@UseGuards(JwtAuthGuard)
export class UserController {
  constructor(private readonly userService: UserService) {}

  @Get("me")
  @ApiOperation({ summary: "Get the current user's own account" })
  @ApiResponse({ status: 200, type: MeDto })
  @ApiResponse({ status: 404, description: "UserNotFound" })
  me(@CurrentUser() user: AuthUser): Promise<MeDto> {
    return this.userService.getMe(user.id);
  }
}
