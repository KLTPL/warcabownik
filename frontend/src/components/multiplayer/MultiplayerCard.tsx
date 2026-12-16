import { Link, useNavigate } from "react-router-dom";
import { Check, Link2, Loader2, Search, Swords, X } from "lucide-react";
import { useTranslation } from "react-i18next";
import { Button } from "@/components/ui/button";
import { buttonVariants } from "@/components/ui/button-variants";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { ErrorAlert } from "@/components/ErrorAlert";
import { UserListItem } from "@/components/friends/UserListItem";
import { InviteToGameDialog } from "@/components/multiplayer/InviteToGameDialog";
import { viewerSideText } from "@/components/multiplayer/sideText";
import { timeControlText } from "@/lib/timeControl";
import { useGameInviteActions } from "@/hooks/useGameInviteActions";
import { useFriendsControllerList } from "../../api/endpoints/friends/friends";
import { useGameInvitesControllerListIncoming } from "../../api/endpoints/game-invites/game-invites";

const FRIENDS_SHOWN = 5;

/** Dashboard card for playing people: invites waiting, friends to invite, a link. */
export function MultiplayerCard() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const actions = useGameInviteActions();
  const { data: incoming } = useGameInvitesControllerListIncoming();
  const { data: friendList, isLoading } = useFriendsControllerList();

  const invites = incoming?.invites ?? [];
  const friends = friendList?.friends ?? [];

  const accept = async (inviteId: string) => {
    const accepted = await actions.accept(inviteId);
    if (accepted?.gameId) navigate(`/game/${accepted.gameId}`);
  };

  return (
    <Card>
      <CardHeader className="space-y-1">
        <CardTitle className="text-xl font-semibold">
          {t("home.multiplayerTitle")}
        </CardTitle>
        <CardDescription>{t("home.multiplayerBody")}</CardDescription>
      </CardHeader>

      <CardContent className="space-y-5">
        {invites.length > 0 && (
          <section className="space-y-1">
            <h3 className="text-sm font-medium text-muted-foreground">
              {t("invites.incomingTitle")}
            </h3>
            <ul className="divide-y">
              {invites.map((invite) => (
                <UserListItem
                  key={invite.id}
                  username={invite.sender.username}
                  subtitle={`${viewerSideText(t, invite.senderSide, false)} · ${timeControlText(t, invite.timeControl)}`}
                >
                  <Button
                    size="sm"
                    onClick={() => void accept(invite.id)}
                    disabled={actions.isBusy("accept", invite.id)}
                  >
                    {actions.isBusy("accept", invite.id) ? (
                      <Loader2 className="animate-spin motion-reduce:animate-none" />
                    ) : (
                      <Check />
                    )}
                    {t("invites.accept")}
                  </Button>
                  <Button
                    variant="ghost"
                    size="icon-sm"
                    className="text-muted-foreground hover:text-destructive"
                    aria-label={t("invites.declineNamed", {
                      username: invite.sender.username,
                    })}
                    title={t("invites.decline")}
                    onClick={() => void actions.decline(invite.id)}
                    disabled={actions.isBusy("decline", invite.id)}
                  >
                    <X />
                  </Button>
                </UserListItem>
              ))}
            </ul>
          </section>
        )}

        <section className="space-y-1">
          <h3 className="text-sm font-medium text-muted-foreground">
            {t("invites.friendsTitle")}
          </h3>
          {isLoading ? (
            <Loader2 className="size-5 animate-spin text-muted-foreground motion-reduce:animate-none" />
          ) : friends.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              {t("invites.noFriends")}
            </p>
          ) : (
            <ul className="divide-y">
              {friends.slice(0, FRIENDS_SHOWN).map(({ user }) => (
                <UserListItem key={user.id} username={user.username}>
                  <InviteToGameDialog
                    friend={user}
                    trigger={(open) => (
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={open}
                        aria-label={t("invites.inviteNamed", {
                          username: user.username,
                        })}
                      >
                        <Swords />
                        {t("invites.invite")}
                      </Button>
                    )}
                  />
                </UserListItem>
              ))}
            </ul>
          )}
          {friends.length > FRIENDS_SHOWN && (
            <Link
              to="/friends"
              className="inline-block pt-1 text-sm font-medium text-primary underline-offset-4 hover:underline"
            >
              {t("invites.moreFriends")}
            </Link>
          )}
        </section>

        <ErrorAlert code={actions.error} />

        <Link
          to="/play/match"
          className={buttonVariants({ className: "w-full" })}
        >
          <Search />
          {t("matchmaking.findMatch")}
        </Link>

        <InviteToGameDialog
          trigger={(open) => (
            <Button variant="outline" className="w-full" onClick={open}>
              <Link2 />
              {t("invites.createLink")}
            </Button>
          )}
        />
      </CardContent>
    </Card>
  );
}
