import { CanActivate, ExecutionContext, Injectable } from "@nestjs/common";
import { JwtService } from "@nestjs/jwt";
import { Socket } from "socket.io";
import { WsException } from "@nestjs/websockets";
import { JwtPayload, SocketUser, WithSocketUser } from "../auth.types";
import { ACCESS_TOKEN_AUDIENCE } from "../token.service";

/**
 * Verifies the access token a client sent in its handshake. Throws
 * WsException("Unauthorized") when it is missing or invalid.
 */
export function verifySocketToken(
  jwtService: JwtService,
  client: Socket,
): SocketUser {
  try {
    // `handshake.auth` is a free-form bag, so nothing is known about `token`
    // until it has been narrowed.
    const token: unknown = client.handshake.auth.token;

    if (typeof token !== "string" || !token) throw new Error();

    const payload = jwtService.verify<JwtPayload>(token, {
      secret: process.env.JWT_SECRET,
      audience: ACCESS_TOKEN_AUDIENCE,
    });

    return { sub: payload.sub };
  } catch {
    throw new WsException("Unauthorized");
  }
}

@Injectable()
export class WsJwtGuard implements CanActivate {
  constructor(private jwtService: JwtService) {}

  canActivate(context: ExecutionContext): boolean {
    const client = context.switchToWs().getClient<Socket & WithSocketUser>();
    client.user = verifySocketToken(this.jwtService, client);
    return true;
  }
}
