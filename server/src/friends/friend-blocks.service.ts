import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import { FriendshipStatus } from "generated/prisma/enums";
import { PrismaService } from "src/prisma/prisma.service";
import { BlockedUserListDto } from "./dto/friends-responses.dto";
import { pairKey, PUBLIC_USER_SELECT } from "./friendship.utils";
import { FriendsGateway } from "./friends.gateway";

@Injectable()
export class FriendBlocksService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly notify: FriendsGateway,
  ) {}

  async list(me: string): Promise<BlockedUserListDto> {
    const rows = await this.prisma.friendship.findMany({
      where: { requesterId: me, status: FriendshipStatus.BLOCKED },
      include: { addressee: { select: PUBLIC_USER_SELECT } },
      orderBy: { updatedAt: "desc" },
    });
    return {
      users: rows.map((row) => ({
        user: row.addressee,
        blockedAt: row.updatedAt,
      })),
    };
  }

  /**
   * Replaces any request or friendship between the pair. If they already
   * blocked `me`, the pair stays blocked their way: one row per pair can't
   * hold both, and either way the two can't interact.
   */
  async block(me: string, userId: string): Promise<void> {
    if (userId === me) throw new BadRequestException("CannotBlockSelf");
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { id: true },
    });
    if (!user) throw new NotFoundException("UserNotFound");

    const key = pairKey(me, userId);
    const row = await this.prisma.friendship.findUnique({
      where: { pairKey: key },
    });
    if (row?.status === FriendshipStatus.BLOCKED) return;

    const blocked = {
      requesterId: me,
      addresseeId: userId,
      status: FriendshipStatus.BLOCKED,
    };
    await this.prisma.friendship.upsert({
      where: { pairKey: key },
      create: { pairKey: key, ...blocked },
      update: blocked,
    });
    // Tells them only to refetch; the block itself stays hidden from them.
    this.notify.changed(userId);
  }

  async unblock(me: string, userId: string): Promise<void> {
    const { count } = await this.prisma.friendship.deleteMany({
      where: {
        pairKey: pairKey(me, userId),
        requesterId: me,
        status: FriendshipStatus.BLOCKED,
      },
    });
    if (count === 0) throw new NotFoundException("BlockNotFound");
    this.notify.changed(userId);
  }
}
