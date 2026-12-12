import type { TFunction } from "i18next";
import { InviteSide } from "../../api/models";

/** "You play White/Black", or "random", as seen by the sender or the other side. */
export function viewerSideText(
  t: TFunction,
  senderSide: InviteSide,
  viewerIsSender: boolean
): string {
  if (senderSide === InviteSide.RANDOM) return t("invites.sidesRandom");
  const viewerIsWhite = (senderSide === InviteSide.WHITE) === viewerIsSender;
  return viewerIsWhite ? t("invites.youPlayWhite") : t("invites.youPlayBlack");
}
