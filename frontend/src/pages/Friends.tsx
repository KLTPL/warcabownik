import { Navigate, useNavigate } from "react-router-dom";
import { ArrowLeft } from "lucide-react";
import { useTranslation } from "react-i18next";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/context/auth-context";
import { AddFriendCard } from "@/components/friends/AddFriendCard";
import { FriendRequestsCard } from "@/components/friends/FriendRequestsCard";
import { FriendsListCard } from "@/components/friends/FriendsListCard";
import { BlockedUsersCard } from "@/components/friends/BlockedUsersCard";

export function Friends() {
  const { isLoggedIn } = useAuth();
  const navigate = useNavigate();
  const { t } = useTranslation();
  if (!isLoggedIn) return <Navigate to="/auth" replace />;

  return (
    <div className="max-w-3xl mx-auto mt-4 sm:mt-8 space-y-6 sm:px-4">
      <Button
        variant="ghost"
        size="sm"
        className="gap-2 text-muted-foreground hover:text-foreground"
        onClick={() => navigate("/")}
      >
        <ArrowLeft className="w-4 h-4" /> {t("common.backToDashboard")}
      </Button>

      <FriendRequestsCard />
      <FriendsListCard />
      <AddFriendCard />
      <BlockedUsersCard />
    </div>
  );
}
