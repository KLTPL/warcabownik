import { useNavigate } from "react-router-dom";
import { ArrowRight, Users } from "lucide-react";
import { useTranslation } from "react-i18next";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { UserListItem } from "@/components/friends/UserListItem";
import {
  useFriendsControllerList,
  useFriendsControllerListRequests,
} from "../../api/endpoints/friends/friends";

const PREVIEW_LIMIT = 5;

/** Dashboard card: a few friends and the number of requests waiting. */
export function FriendsSummaryCard() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { data: friendList } = useFriendsControllerList();
  const { data: requests } = useFriendsControllerListRequests();

  const friends = friendList?.friends ?? [];
  const waiting = requests?.incoming.length ?? 0;

  return (
    <Card>
      <CardHeader className="flex flex-row items-center justify-between space-y-0">
        <div className="space-y-1">
          <CardTitle className="text-xl flex items-center gap-2">
            <Users className="w-5 h-5 text-primary" />
            {t("friends.listTitle")}
          </CardTitle>
          <CardDescription>
            {t("friends.friendsCount", { count: friends.length })}
          </CardDescription>
        </div>
        {waiting > 0 && (
          <Badge>{t("friends.requestsWaiting", { count: waiting })}</Badge>
        )}
      </CardHeader>
      <CardContent className="space-y-4">
        {friends.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            {t("friends.noFriends")}
          </p>
        ) : (
          <ul className="space-y-2">
            {friends.slice(0, PREVIEW_LIMIT).map(({ user }) => (
              <UserListItem key={user.id} username={user.username} />
            ))}
          </ul>
        )}
        <Button
          variant="outline"
          className="w-full gap-2"
          onClick={() => navigate("/friends")}
        >
          {t("friends.manage")} <ArrowRight className="w-4 h-4" />
        </Button>
      </CardContent>
    </Card>
  );
}
