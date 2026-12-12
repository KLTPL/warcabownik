import { useNavigate, useParams } from "react-router-dom";
import { Check, Clock, Loader2, UserPlus } from "lucide-react";
import { useTranslation } from "react-i18next";
import { Button } from "@/components/ui/button";
import { ErrorAlert } from "@/components/ErrorAlert";
import { RedirectToAuth } from "@/components/RedirectToAuth";
import { UserAvatar } from "@/components/friends/UserListItem";
import { useAuth } from "@/context/auth-context";
import { useFriendActions } from "@/hooks/useFriendActions";
import { getApiErrorCode } from "@/lib/apiError";
import { useFriendsControllerLookup } from "../api/endpoints/friends/friends";
import { RelationStatus } from "../api/models";
import type { UserRelationDto } from "../api/models";

/** Landing page of a shareable friend link: /friends/add/:username. */
export function AddFriend() {
  const { isLoggedIn } = useAuth();
  const { username = "" } = useParams();
  if (!isLoggedIn) return <RedirectToAuth />;
  return <AddFriendLanding username={username} />;
}

function AddFriendLanding({ username }: { username: string }) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { data, error, isLoading } = useFriendsControllerLookup(username, {
    query: { retry: false },
  });

  const renderBody = () => {
    if (isLoading)
      return (
        <Loader2 className="mx-auto size-5 animate-spin text-muted-foreground"/>
      );
    if (error || !data) return <ErrorAlert code={getApiErrorCode(error)} />;
    return <RelationPanel relation={data} />;
  };

  return (
    <div className="mx-auto max-w-sm space-y-6">
      <header className="space-y-1">
        <h1 className="text-3xl font-bold tracking-tight">
          {t("friends.inviteTitle")}
        </h1>
        <p className="text-muted-foreground">{t("friends.inviteDescription")}</p>
      </header>
      <section className="space-y-4 rounded-xl border bg-card p-6">
        {renderBody()}
      </section>
      <Button
        variant="outline"
        className="w-full"
        onClick={() => navigate("/friends")}
      >
        {t("friends.goToFriends")}
      </Button>
    </div>
  );
}

function RelationPanel({ relation }: { relation: UserRelationDto }) {
  const { t } = useTranslation();
  const actions = useFriendActions();
  const { user, status } = relation;

  const renderAction = () => {
    switch (status) {
      case RelationStatus.SELF:
        return (
          <p className="text-sm text-center text-muted-foreground">
            {t("friends.ownLink")}
          </p>
        );
      case RelationStatus.FRIENDS:
        return (
          <p className="flex items-center justify-center gap-2 text-sm text-success">
            <Check className="w-4 h-4" /> {t("friends.alreadyFriends")}
          </p>
        );
      case RelationStatus.OUTGOING:
        return (
          <p className="flex items-center justify-center gap-2 text-sm text-muted-foreground">
            <Clock className="w-4 h-4" /> {t("friends.requestPending")}
          </p>
        );
      case RelationStatus.BLOCKED:
        return (
          <Button
            variant="outline"
            className="w-full"
            onClick={() => void actions.unblock(user.id)}
            disabled={actions.isBusy("unblock", user.id)}
          >
            {t("friends.unblock")}
          </Button>
        );
      // Sending to someone who already asked you accepts their request.
      case RelationStatus.INCOMING:
      case RelationStatus.NONE:
        return (
          <Button
            className="w-full gap-2"
            onClick={() => void actions.sendRequest(user.username)}
            disabled={actions.isBusy("send", user.username)}
          >
            {actions.isBusy("send", user.username) ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <UserPlus className="w-4 h-4" />
            )}
            {status === RelationStatus.INCOMING
              ? t("friends.acceptTheirRequest")
              : t("friends.sendRequest")}
          </Button>
        );
    }
  };

  return (
    <>
      <div className="flex flex-col items-center gap-2">
        <UserAvatar username={user.username} />
        <p className="font-heading text-xl font-semibold">{user.username}</p>
      </div>
      {renderAction()}
      <ErrorAlert code={actions.error} />
    </>
  );
}
