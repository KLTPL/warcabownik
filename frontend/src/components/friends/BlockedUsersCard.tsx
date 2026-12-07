import { Loader2 } from "lucide-react";
import { useTranslation } from "react-i18next";
import { Button } from "@/components/ui/button";
import { ErrorAlert } from "@/components/ErrorAlert";
import { LoadError } from "@/components/LoadError";
import { SectionCard } from "@/components/SectionCard";
import { UserListItem } from "@/components/friends/UserListItem";
import { formatDate } from "@/components/friends/formatDate";
import { useFriendActions } from "@/hooks/useFriendActions";
import { useFriendsControllerListBlocks } from "../../api/endpoints/friends/friends";

/** Users the current user blocked; unblocking lets either side ask again. */
export function BlockedUsersCard() {
  const { t, i18n } = useTranslation();
  const actions = useFriendActions();
  const { data, isLoading, isError, refetch } = useFriendsControllerListBlocks();

  const renderList = () => {
    if (isError) return <LoadError onRetry={() => void refetch()} />;
    if (isLoading || !data) {
      return <Loader2 className="w-5 h-5 animate-spin text-muted-foreground" />;
    }
    if (data.users.length === 0) {
      return (
        <p className="text-sm text-muted-foreground">
          {t("friends.noBlocked")}
        </p>
      );
    }
    return (
      <ul className="divide-y">
        {data.users.map(({ user, blockedAt }) => (
          <UserListItem
            key={user.id}
            username={user.username}
            subtitle={t("friends.blockedOn", {
              date: formatDate(blockedAt, i18n.language),
            })}
          >
            <Button
              variant="outline"
              size="sm"
              className="gap-1.5"
              onClick={() => void actions.unblock(user.id)}
              disabled={actions.isBusy("unblock", user.id)}
            >
              {actions.isBusy("unblock", user.id) && (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              )}
              {t("friends.unblock")}
            </Button>
          </UserListItem>
        ))}
      </ul>
    );
  };

  return (
    <SectionCard
      title={t("friends.blockedTitle")}
      description={t("friends.blockedDescription")}
    >
      {renderList()}
      <ErrorAlert code={actions.error} />
    </SectionCard>
  );
}
