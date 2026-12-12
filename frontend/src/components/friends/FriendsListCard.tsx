import { Ban, Loader2, Swords, UserMinus } from "lucide-react";
import { useTranslation } from "react-i18next";
import { Button } from "@/components/ui/button";
import { ErrorAlert } from "@/components/ErrorAlert";
import { LoadError } from "@/components/LoadError";
import { ConfirmAction } from "@/components/friends/ConfirmAction";
import { SectionCard } from "@/components/SectionCard";
import { UserListItem } from "@/components/friends/UserListItem";
import { formatDate } from "@/components/friends/formatDate";
import { InviteToGameDialog } from "@/components/multiplayer/InviteToGameDialog";
import { useFriendActions } from "@/hooks/useFriendActions";
import { useFriendsControllerList } from "../../api/endpoints/friends/friends";

/** Accepted friends: invite one to a game, remove or block them. */
export function FriendsListCard() {
  const { t, i18n } = useTranslation();
  const actions = useFriendActions();
  const { data, isLoading, isError, refetch } = useFriendsControllerList();

  const renderList = () => {
    if (isError) return <LoadError onRetry={() => void refetch()} />;
    if (isLoading || !data) {
      return <Loader2 className="w-5 h-5 animate-spin text-muted-foreground" />;
    }
    if (data.friends.length === 0) {
      return (
        <p className="text-sm text-muted-foreground">
          {t("friends.noFriends")}
        </p>
      );
    }
    return (
      <ul className="divide-y">
        {data.friends.map(({ user, since }) => (
          <UserListItem
            key={user.id}
            username={user.username}
            subtitle={t("friends.friendsSince", {
              date: formatDate(since, i18n.language),
            })}
          >
            <InviteToGameDialog
              friend={user}
              trigger={(open) => (
                <Button
                  variant="ghost"
                  size="icon"
                  className="text-muted-foreground hover:text-primary"
                  aria-label={t("invites.inviteNamed", {
                    username: user.username,
                  })}
                  title={t("invites.inviteNamed", { username: user.username })}
                  onClick={open}
                >
                  <Swords />
                </Button>
              )}
            />
            <ConfirmAction
              icon={UserMinus}
              label={t("friends.removeNamed", { username: user.username })}
              confirmLabel={t("friends.remove")}
              isBusy={actions.isBusy("remove", user.id)}
              onConfirm={() => void actions.remove(user.id)}
            />
            <ConfirmAction
              icon={Ban}
              label={t("friends.blockNamed", { username: user.username })}
              confirmLabel={t("friends.block")}
              isBusy={actions.isBusy("block", user.id)}
              onConfirm={() => void actions.block(user.id)}
            />
          </UserListItem>
        ))}
      </ul>
    );
  };

  return (
    <SectionCard
      title={t("friends.listTitle")}
      description={t("friends.listDescription")}
    >
      {renderList()}
      <ErrorAlert code={actions.error} />
    </SectionCard>
  );
}
