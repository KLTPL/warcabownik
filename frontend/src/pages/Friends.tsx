import { Navigate } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { useAuth } from "@/context/auth-context";
import { AddFriendCard } from "@/components/friends/AddFriendCard";
import { FriendRequestsCard } from "@/components/friends/FriendRequestsCard";
import { FriendsListCard } from "@/components/friends/FriendsListCard";
import { BlockedUsersCard } from "@/components/friends/BlockedUsersCard";

export function Friends() {
  const { isLoggedIn } = useAuth();
  const { t } = useTranslation();
  if (!isLoggedIn) return <Navigate to="/auth" replace />;

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <header className="space-y-1">
        <h1 className="text-3xl font-bold tracking-tight">{t("friends.pageTitle")}</h1>
        <p className="text-muted-foreground">{t("friends.pageDescription")}</p>
      </header>

      <FriendRequestsCard />
      <FriendsListCard />
      <AddFriendCard />
      <BlockedUsersCard />
    </div>
  );
}
