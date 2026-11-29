import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import { FriendshipStatus } from "generated/prisma/enums";
import { PrismaService } from "src/prisma/prisma.service";
import { uniqueViolationConstraint } from "src/prisma/prisma-errors";
import {
  FriendDto,
  FriendListDto,
  FriendRequestsDto,
  PublicUserDto,
  RelationStatus,
  UserRelationDto,
} from "./dto/friends-responses.dto";
import {
  type FriendshipWithUsers,
  otherUser,
  pairKey,
  PUBLIC_USER_SELECT,
  relationOf,
  WITH_USERS,
} from "./friendship.utils";
import { FriendsGateway } from "./friends.gateway";

@Injectable()
export class FriendsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly notify: FriendsGateway,
  ) {}

  async listFriends(me: string): Promise<FriendListDto> {
    const rows = await this.involving(me, FriendshipStatus.ACCEPTED);
    return {
      friends: rows.map((row) => ({
        user: otherUser(row, me),
        since: row.updatedAt,
      })),
    };
  }

  async listRequests(me: string): Promise<FriendRequestsDto> {
    const rows = await this.involving(me, FriendshipStatus.PENDING);
    const toDto = (row: FriendshipWithUsers) => ({
      id: row.id,
      user: otherUser(row, me),
      createdAt: row.createdAt,
    });
    return {
      incoming: rows.filter((r) => r.addresseeId === me).map(toDto),
      outgoing: rows.filter((r) => r.requesterId === me).map(toDto),
    };
  }

  /** Resolves a shareable-link username to a user and how `me` relates to them. */
  async lookup(me: string, username: string): Promise<UserRelationDto> {
    const user = await this.findUserByUsername(username);
    if (user.id === me) return { user, status: RelationStatus.SELF };
    const relation = relationOf(await this.findPair(me, user.id), me);
    if (relation === "BLOCKED_BY_THEM")
      throw new NotFoundException("UserNotFound");
    return { user, status: relation };
  }

  /**
   * Sends a request, or accepts theirs if they already asked `me`. Returns
   * the resulting relation: OUTGOING or FRIENDS.
   */
  async sendRequest(me: string, username: string): Promise<UserRelationDto> {
    const user = await this.findUserByUsername(username);
    if (user.id === me) throw new BadRequestException("CannotFriendSelf");
    const row = await this.findPair(me, user.id);

    switch (relationOf(row, me)) {
      case RelationStatus.NONE: {
        const requestId = await this.createRequest(me, user.id);
        this.notify.requestReceived(user.id, {
          requestId,
          from: await this.publicUser(me),
        });
        return { user, status: RelationStatus.OUTGOING };
      }
      case RelationStatus.INCOMING:
        await this.prisma.friendship.update({
          where: { id: row!.id },
          data: { status: FriendshipStatus.ACCEPTED },
        });
        this.notify.requestAccepted(user.id, {
          friend: await this.publicUser(me),
        });
        return { user, status: RelationStatus.FRIENDS };
      case RelationStatus.OUTGOING:
        throw new ConflictException("FriendRequestAlreadySent");
      case RelationStatus.FRIENDS:
        throw new ConflictException("AlreadyFriends");
      case RelationStatus.BLOCKED:
        throw new ConflictException("UserBlocked");
      default:
        throw new NotFoundException("UserNotFound");
    }
  }

  /** Only the recipient can accept a request. */
  async acceptRequest(me: string, requestId: string): Promise<FriendDto> {
    const row = await this.prisma.friendship.findFirst({
      where: {
        id: requestId,
        addresseeId: me,
        status: FriendshipStatus.PENDING,
      },
      include: WITH_USERS,
    });
    if (!row) throw new NotFoundException("FriendRequestNotFound");
    // Conditional, so a request cancelled meanwhile can't turn into a friendship.
    const { count } = await this.prisma.friendship.updateMany({
      where: { id: requestId, status: FriendshipStatus.PENDING },
      data: { status: FriendshipStatus.ACCEPTED },
    });
    if (count === 0) throw new NotFoundException("FriendRequestNotFound");
    this.notify.requestAccepted(row.requesterId, { friend: row.addressee });
    return { user: row.requester, since: new Date() };
  }

  /** The recipient declines, or the sender cancels. */
  async deleteRequest(me: string, requestId: string): Promise<void> {
    const pending = {
      id: requestId,
      status: FriendshipStatus.PENDING,
      OR: [{ requesterId: me }, { addresseeId: me }],
    };
    // Read first only to learn who the other party is; the conditional delete
    // decides whether it still existed.
    const row = await this.prisma.friendship.findFirst({ where: pending });
    const { count } = await this.prisma.friendship.deleteMany({
      where: pending,
    });
    if (!row || count === 0) {
      throw new NotFoundException("FriendRequestNotFound");
    }
    this.notify.changed(
      row.requesterId === me ? row.addresseeId : row.requesterId,
    );
  }

  async removeFriend(me: string, userId: string): Promise<void> {
    const { count } = await this.prisma.friendship.deleteMany({
      where: {
        pairKey: pairKey(me, userId),
        status: FriendshipStatus.ACCEPTED,
      },
    });
    if (count === 0) throw new NotFoundException("FriendNotFound");
    this.notify.changed(userId);
  }

  /**
   * Exact match first; usernames are unique only case-sensitively, so a
   * case-insensitive match is the fallback, not the rule.
   */
  private async findUserByUsername(username: string): Promise<PublicUserDto> {
    const user =
      (await this.prisma.user.findUnique({
        where: { username },
        select: PUBLIC_USER_SELECT,
      })) ??
      (await this.prisma.user.findFirst({
        where: { username: { equals: username, mode: "insensitive" } },
        select: PUBLIC_USER_SELECT,
      }));
    if (!user) throw new NotFoundException("UserNotFound");
    return user;
  }

  private async publicUser(id: string): Promise<PublicUserDto> {
    return this.prisma.user.findUniqueOrThrow({
      where: { id },
      select: PUBLIC_USER_SELECT,
    });
  }

  private findPair(a: string, b: string) {
    return this.prisma.friendship.findUnique({
      where: { pairKey: pairKey(a, b) },
    });
  }

  private involving(
    me: string,
    status: FriendshipStatus,
  ): Promise<FriendshipWithUsers[]> {
    return this.prisma.friendship.findMany({
      where: { status, OR: [{ requesterId: me }, { addresseeId: me }] },
      include: WITH_USERS,
      orderBy: { updatedAt: "desc" },
    });
  }

  /** Returns the new request's id. */
  private async createRequest(me: string, userId: string): Promise<string> {
    try {
      const { id } = await this.prisma.friendship.create({
        data: {
          pairKey: pairKey(me, userId),
          requesterId: me,
          addresseeId: userId,
        },
      });
      return id;
    } catch (error) {
      // The other user sent theirs at the same moment.
      if (uniqueViolationConstraint(error)?.includes("pairKey")) {
        throw new ConflictException("FriendRequestAlreadySent");
      }
      throw error;
    }
  }
}
