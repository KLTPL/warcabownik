import { useTranslation } from "react-i18next";

// Stable codes thrown by the server (see server/src/**: game.service.ts,
// auth.service.ts, mfa.service.ts, passkey/*.service.ts, token.service.ts,
// user.service.ts, friends/*.service.ts, game-invites.service.ts, the auth guards and the auth DTOs), plus client-only codes
// (authFailed, unexpected, PasskeyAlreadyRegistered, PasskeyBrowserError).
const ERROR_CODES = [
  "InvalidCredentials",
  "InvalidTotpCode",
  "MfaTokenInvalid",
  "TooManyAttempts",
  "TotpAlreadyEnabled",
  "TotpNotEnabled",
  "TotpSetupMissing",
  "ChallengeExpired",
  "PasskeyNotFound",
  "PasskeyVerificationFailed",
  "PasskeyNameInvalid",
  "PasskeyAlreadyRegistered",
  "PasskeyBrowserError",
  "EmailAlreadyUsed",
  "UsernameAlreadyUsed",
  "TokenExpired",
  "InvalidToken",
  "Unauthorized",
  "InvalidEmail",
  "WeakPassword",
  "UsernameTooShort",
  "UsernameTooLong",
  "InvalidMove",
  "GameNotFound",
  "GameAlreadyFinished",
  "NotYourTurn",
  "TimeExpired",
  "FailedToFetchAiMove",
  "UserNotFound",
  "CannotFriendSelf",
  "CannotBlockSelf",
  "AlreadyFriends",
  "FriendRequestAlreadySent",
  "FriendRequestNotFound",
  "FriendNotFound",
  "UserBlocked",
  "BlockNotFound",
  "NotFriends",
  "GameInviteNotFound",
  "GameInviteExpired",
  "GameInviteNotPending",
  "CannotAcceptOwnInvite",
  "InvalidTimeControl",
  "authFailed",
  "unexpected",
] as const;

export type ErrorCode = (typeof ERROR_CODES)[number];

export function isErrorCode(value: unknown): value is ErrorCode {
  return (
    typeof value === "string" &&
    (ERROR_CODES as readonly string[]).includes(value)
  );
}

/**
 * Translates a server error code. Anything unrecognised is passed through
 * verbatim, so a code the frontend doesn't know yet still shows the server's
 * own text rather than a blank box or a raw translation key.
 */
export function useErrorMessage() {
  const { t } = useTranslation();

  return (raw: string | null | undefined): string | null => {
    if (!raw) return null;
    return isErrorCode(raw) ? t(`errors.${raw}`) : raw;
  };
}
