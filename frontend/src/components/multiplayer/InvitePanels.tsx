import { useState } from "react";
import { Check, Clock, Copy, Loader2, Swords, Timer } from "lucide-react";
import { useTranslation } from "react-i18next";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { UserAvatar } from "@/components/friends/UserListItem";
import { viewerSideText } from "@/components/multiplayer/sideText";
import { formatCountdown } from "@/hooks/useNow";
import { gameInviteLink } from "@/lib/gameInviteLink";
import { timeControlText } from "@/lib/timeControl";
import type { GameInviteDto } from "../../api/models";

interface PendingPanelProps {
  invite: GameInviteDto;
  /** Milliseconds until the invite expires. */
  remaining: number;
}

function PlayerHeading({ username, text }: { username: string; text: string }) {
  return (
    <div className="flex flex-col items-center gap-2 text-center">
      <UserAvatar username={username} />
      <p className="font-heading text-xl font-semibold">{text}</p>
    </div>
  );
}

function InviteFacts({
  invite,
  remaining,
  viewerIsSender,
}: PendingPanelProps & { viewerIsSender: boolean }) {
  const { t } = useTranslation();
  return (
    <div className="flex flex-wrap items-center justify-center gap-x-4 gap-y-1 text-sm text-muted-foreground">
      <span className="flex items-center gap-1.5">
        <Swords className="size-4" />
        {viewerSideText(t, invite.senderSide, viewerIsSender)}
      </span>
      <span className="flex items-center gap-1.5 tabular-nums">
        <Timer className="size-4" />
        {t("invites.timeControlFact", {
          time: timeControlText(t, invite.timeControl),
        })}
      </span>
      <span className="flex items-center gap-1.5 tabular-nums">
        <Clock className="size-4" />
        {t("invites.expiresIn", { time: formatCountdown(remaining) })}
      </span>
    </div>
  );
}

/** The sender's lobby: who they wait for, or the link to send. */
export function SenderPanel({
  invite,
  remaining,
  isCancelling,
  onCancel,
}: PendingPanelProps & { isCancelling: boolean; onCancel: () => void }) {
  const { t } = useTranslation();
  const [copied, setCopied] = useState(false);
  const link = gameInviteLink(invite.id);

  const copy = async () => {
    await navigator.clipboard.writeText(link);
    setCopied(true);
  };

  return (
    <>
      {invite.recipient ? (
        <PlayerHeading
          username={invite.recipient.username}
          text={t("invites.waitingFor", {
            username: invite.recipient.username,
          })}
        />
      ) : (
        <div className="space-y-1.5">
          <p className="text-sm">{t("invites.shareLink")}</p>
          <div className="flex gap-2">
            <Input
              readOnly
              value={link}
              aria-label={t("invites.shareLink")}
              className="font-mono text-xs"
            />
            <Button
              type="button"
              variant="outline"
              className="gap-2 shrink-0"
              onClick={() => void copy()}
            >
              {copied ? <Check /> : <Copy />}
              {copied ? t("friends.copied") : t("friends.copyLink")}
            </Button>
          </div>
          <p className="flex items-center gap-2 text-sm text-muted-foreground">
            <Loader2 className="size-4 animate-spin motion-reduce:animate-none" />
            {t("invites.waitingForAnyone")}
          </p>
        </div>
      )}
      <InviteFacts invite={invite} remaining={remaining} viewerIsSender />
      <Button
        variant="outline"
        className="w-full gap-2"
        onClick={onCancel}
        disabled={isCancelling}
      >
        {isCancelling && (
          <Loader2 className="size-4 animate-spin motion-reduce:animate-none" />
        )}
        {t("invites.cancelInvite")}
      </Button>
    </>
  );
}

/** What the invited friend, or anyone with the link, answers. */
export function RecipientPanel({
  invite,
  remaining,
  isAccepting,
  isDeclining,
  onAccept,
  onDecline,
}: PendingPanelProps & {
  isAccepting: boolean;
  isDeclining: boolean;
  onAccept: () => void;
  /** Null for a link: there is nobody to tell, so the visitor just leaves. */
  onDecline: (() => void) | null;
}) {
  const { t } = useTranslation();
  return (
    <>
      <PlayerHeading
        username={invite.sender.username}
        text={t("invites.invitesYou", { username: invite.sender.username })}
      />
      <InviteFacts
        invite={invite}
        remaining={remaining}
        viewerIsSender={false}
      />
      <div className="flex flex-col-reverse gap-2 sm:flex-row">
        {onDecline && (
          <Button
            variant="outline"
            className="flex-1 gap-2"
            onClick={onDecline}
            disabled={isDeclining || isAccepting}
          >
            {isDeclining && (
              <Loader2 className="size-4 animate-spin motion-reduce:animate-none" />
            )}
            {t("invites.decline")}
          </Button>
        )}
        <Button
          className="flex-1 gap-2"
          onClick={onAccept}
          disabled={isAccepting || isDeclining}
        >
          {isAccepting ? (
            <Loader2 className="size-4 animate-spin motion-reduce:animate-none" />
          ) : (
            <Swords className="size-4" />
          )}
          {t("invites.acceptAndPlay")}
        </Button>
      </div>
    </>
  );
}
