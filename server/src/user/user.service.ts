import {
  ConflictException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import { randomInt } from "node:crypto";
import { Prisma } from "generated/prisma/client";
import { PrismaService } from "src/prisma/prisma.service";
import { uniqueViolationConstraint } from "src/prisma/prisma-errors";
import { UserEntity } from "./entities/user.entity";
import { NewOAuthUser, OAuthUserDetails } from "src/auth/auth.types";

// Matches RegisterDto's @MaxLength on username.
const USERNAME_MAX_LENGTH = 50;
const OAUTH_USERNAME_ATTEMPTS = 5;

@Injectable()
export class UserService {
  constructor(private readonly prisma: PrismaService) {}

  async findByEmail(email: string) {
    return await this.prisma.user.findUnique({ where: { email } });
  }

  async getMe(id: string) {
    const user = await this.prisma.user.findUnique({
      where: { id },
      select: { id: true, username: true, email: true },
    });
    if (!user) throw new NotFoundException("UserNotFound");
    return user;
  }

  async findByGoogleId(googleId: string) {
    return this.prisma.user.findUnique({ where: { googleId } });
  }

  async findByGithubId(githubId: string) {
    return this.prisma.user.findUnique({ where: { githubId } });
  }

  /**
   * The provider's username may already belong to another account, so on a
   * clash retry with a random numeric suffix rather than fail the sign-in.
   */
  async createOAuthUser(dto: NewOAuthUser) {
    for (let attempt = 0; attempt < OAUTH_USERNAME_ATTEMPTS; attempt++) {
      const username =
        attempt === 0 ? dto.username : withRandomSuffix(dto.username);
      try {
        return await this.prisma.user.create({ data: { ...dto, username } });
      } catch (error) {
        if (uniqueViolationField(error) !== "username") throw error;
      }
    }
    throw new ConflictException("UsernameAlreadyUsed");
  }

  async linkOAuthProvider(
    userId: string,
    data: Pick<OAuthUserDetails, "googleId" | "githubId">,
  ) {
    return this.prisma.user.update({
      where: { id: userId },
      data,
    });
  }

  async create(data: Prisma.UserCreateInput): Promise<UserEntity | undefined> {
    try {
      return await this.prisma.user.create({
        data,
        omit: { passwordHash: true, totpSecretEnc: true },
      });
    } catch (error) {
      switch (uniqueViolationField(error)) {
        case "username":
          throw new ConflictException("UsernameAlreadyUsed");
        case "email":
          throw new ConflictException("EmailAlreadyUsed");
        default:
          throw error;
      }
    }
  }
}

function withRandomSuffix(username: string): string {
  const suffix = `_${randomInt(1000, 10000)}`;
  return username.slice(0, USERNAME_MAX_LENGTH - suffix.length) + suffix;
}

/** Names the User field whose unique constraint the error tripped, if any. */
function uniqueViolationField(error: unknown): "username" | "email" | null {
  const name = uniqueViolationConstraint(error);
  if (name?.includes("username")) return "username";
  if (name?.includes("email")) return "email";
  return null;
}
