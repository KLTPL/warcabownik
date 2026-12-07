import { Ban, Check, Loader2, X } from "lucide-react";
import { useTranslation } from "react-i18next";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ErrorAlert } from "@/components/ErrorAlert";
import { LoadError } from "@/components/LoadError";
import { ConfirmAction } from "@/components/friends/ConfirmAction";
import { SectionCard } from "@/components/SectionCard";
import { UserListItem } from "@/components/friends/UserListItem";
import { formatDate } from "@/components/friends/formatDate";
import { useFriendActions } from "@/hooks/useFriendActions";
import { useFriendsControllerListRequests } from "../../api/endpoints/friends/friends";

/** Incoming requests to accept, decline or block, and sent ones to cancel. */
export function FriendRequestsCard() {
  const { t, i18n } = useTranslation();
  const actions = useFriendActions();
  const { data, isLoading, isError, refetch } = useFriendsControllerListRequests();

  const renderBody = () => {
    if (isError) return <LoadError onRetry={() => void refetch()} />;
    if (isLoading || !data) {
      return <Loader2 className="w-5 h-5 animate-spin text-muted-foreground" />;
    }
    if (data.incoming.length === 0 && data.outgoing.length === 0) {
      return (
        <p className="text-sm text-muted-foreground">
          {t("friends.noRequests")}
        </p>
      );
    }
    return (
      <>
        {data.incoming.length > 0 && (
          <section className="space-y-2">
            <h3 className="font-sans text-sm font-medium text-muted-foreground">{t("friends.incoming")}</h3>
            <ul className="divide-y">
              {data.incoming.map((request) => (
                <UserListItem
                  key={request.id}
                  username={request.user.username}
                  subtitle={t("friends.receivedOn", {
                    date: formatDate(request.createdAt, i18n.language),
                  })}
                >
                  <Button
                    size="sm"
                    className="gap-1.5"
                    onClick={() => void actions.accept(request.id)}
                    disabled={actions.isBusy("accept", request.id)}
                  >
                    {actions.isBusy("accept", request.id) ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Check className="w-3.5 h-3.5" />
                    )}
                    {t("friends.accept")}
                  </Button>
                  <Button
                    variant="ghost"
                    size="icon"
                    className="text-muted-foreground hover:text-foreground"
                    aria-label={t("friends.declineNamed", {
                      username: request.user.username,
                    })}
                    title={t("friends.declineNamed", {
                      username: request.user.username,
                    })}
                    onClick={() => void actions.decline(request.id)}
                    disabled={actions.isBusy("decline", request.id)}
                  >
                    <X className="w-4 h-4" />
                  </Button>
                  <ConfirmAction
                    icon={Ban}
                    label={t("friends.blockNamed", {
                      username: request.user.username,
                    })}
                    confirmLabel={t("friends.block")}
                    isBusy={actions.isBusy("block", request.user.id)}
                    onConfirm={() => void actions.block(request.user.id)}
                  />
                </UserListItem>
              ))}
            </ul>
          </section>
        )}
        {data.outgoing.length > 0 && (
          <section className="space-y-2">
            <h3 className="font-sans text-sm font-medium text-muted-foreground">{t("friends.outgoing")}</h3>
            <ul className="divide-y">
              {data.outgoing.map((request) => (
                <UserListItem
                  key={request.id}
                  username={request.user.username}
                  subtitle={t("friends.sentOn", {
                    date: formatDate(request.createdAt, i18n.language),
                  })}
                >
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => void actions.decline(request.id)}
                    disabled={actions.isBusy("decline", request.id)}
                  >
                    {t("friends.cancelRequest")}
                  </Button>
                </UserListItem>
              ))}
            </ul>
          </section>
        )}
      </>
    );
  };

  return (
    <SectionCard
      title={t("friends.requestsTitle")}
      description={t("friends.requestsDescription")}
      aside={
        data && data.incoming.length > 0 ? (
          <Badge className="mt-1 sm:mt-1.5">{data.incoming.length}</Badge>
        ) : undefined
      }
    >
      {renderBody()}
      <ErrorAlert code={actions.error} />
    </SectionCard>
  );
}
