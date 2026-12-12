import { useEffect } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { Loader2 } from "lucide-react";
import { useTranslation } from "react-i18next";
import { Button } from "@/components/ui/button";
import { ErrorAlert } from "@/components/ErrorAlert";
import { RedirectToAuth } from "@/components/RedirectToAuth";
import {
  RecipientPanel,
  SenderPanel,
} from "@/components/multiplayer/InvitePanels";
import { useAuth } from "@/context/auth-context";
import { useGameInviteActions } from "@/hooks/useGameInviteActions";
import { useNow } from "@/hooks/useNow";
import { getApiErrorCode } from "@/lib/apiError";
import { decodeJwtPayload } from "@/lib/jwt";
import { useGameInvitesControllerGet } from "../api/endpoints/game-invites/game-invites";
import { GameInviteStatus } from "../api/models";
import type { GameInviteDto } from "../api/models";

/**
 * Page of a game invite, /play/:inviteId: the sender's lobby while they
 * wait, the invited friend's answer, and the landing page of a shared link.
 */
export function PlayInvite() {
  const { isLoggedIn } = useAuth();
  const { inviteId = "" } = useParams();
  if (!isLoggedIn) return <RedirectToAuth />;
  return <InviteLanding inviteId={inviteId} />;
}

function InviteLanding({ inviteId }: { inviteId: string }) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { token } = useAuth();
  const myId = token ? decodeJwtPayload(token)?.sub : undefined;
  const actions = useGameInviteActions();
  const now = useNow();
  // Refetched when the other side answers, via the notifications socket.
  const {
    data: invite,
    error,
    isLoading,
  } = useGameInvitesControllerGet(inviteId, { query: { retry: false } });

  const isSender = invite?.sender.id === myId;
  const isPlayer = isSender || invite?.recipient?.id === myId;
  const gameToJoin =
    invite?.status === GameInviteStatus.ACCEPTED && isPlayer
      ? invite.gameId
      : null;

  // Accepted elsewhere (by the friend, or in another tab): go play.
  useEffect(() => {
    if (gameToJoin) navigate(`/game/${gameToJoin}`, { replace: true });
  }, [gameToJoin, navigate]);

  const accept = async () => {
    const accepted = await actions.accept(inviteId);
    if (accepted?.gameId)
      navigate(`/game/${accepted.gameId}`, { replace: true });
  };

  const renderBody = () => {
    if (isLoading || gameToJoin)
      return (
        <Loader2 className="mx-auto size-5 animate-spin text-muted-foreground motion-reduce:animate-none" />
      );
    if (error || !invite) return <ErrorAlert code={getApiErrorCode(error)} />;

    const remaining = Date.parse(invite.expiresAt) - now;
    const status =
      invite.status === GameInviteStatus.PENDING && remaining <= 0
        ? GameInviteStatus.EXPIRED
        : invite.status;
    if (status !== GameInviteStatus.PENDING)
      return (
        <p className="text-sm text-center text-muted-foreground">
          {closedText(status, t)}
        </p>
      );

    if (isSender)
      return (
        <SenderPanel
          invite={invite}
          remaining={remaining}
          isCancelling={actions.isBusy("cancel", invite.id)}
          onCancel={() => void actions.cancel(invite.id)}
        />
      );
    return (
      <RecipientPanel
        invite={invite}
        remaining={remaining}
        isAccepting={actions.isBusy("accept", invite.id)}
        isDeclining={actions.isBusy("decline", invite.id)}
        onAccept={() => void accept()}
        onDecline={
          invite.recipient ? () => void actions.decline(invite.id) : null
        }
      />
    );
  };

  return (
    <div className="mx-auto max-w-md space-y-6">
      <header>
        <h1 className="text-3xl font-bold tracking-tight">
          {t("invites.pageTitle")}
        </h1>
      </header>
      <section className="space-y-4 rounded-xl border bg-card p-6">
        {renderBody()}
        <ErrorAlert code={actions.error} />
      </section>
      <Button
        variant="outline"
        className="w-full"
        onClick={() => navigate("/")}
      >
        {t("common.backToDashboard")}
      </Button>
    </div>
  );
}

function closedText(
  status: GameInviteDto["status"],
  t: ReturnType<typeof useTranslation>["t"]
): string {
  switch (status) {
    case GameInviteStatus.ACCEPTED:
      return t("invites.statusAccepted");
    case GameInviteStatus.DECLINED:
      return t("invites.statusDeclined");
    case GameInviteStatus.CANCELLED:
      return t("invites.statusCancelled");
    default:
      return t("invites.statusExpired");
  }
}
