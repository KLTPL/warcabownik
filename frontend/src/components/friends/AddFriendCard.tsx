import { useState } from "react";
import type { FormEvent } from "react";
import { Check, Copy, Loader2, UserPlus } from "lucide-react";
import { useTranslation } from "react-i18next";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ErrorAlert } from "@/components/ErrorAlert";
import { SectionCard } from "@/components/friends/SectionCard";
import { useFriendActions } from "@/hooks/useFriendActions";
import { friendLink } from "@/lib/friendLink";
import { useUserControllerMe } from "../../api/endpoints/user/user";
import { RelationStatus } from "../../api/models";

/** Send a request by username, or copy your own shareable link. */
export function AddFriendCard() {
  const { t } = useTranslation();
  const actions = useFriendActions();
  const { data: me } = useUserControllerMe();
  const [username, setUsername] = useState("");
  const [sent, setSent] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setSent(null);
    const result = await actions.sendRequest(username.trim());
    if (!result) return;
    setUsername("");
    setSent(
      result.status === RelationStatus.FRIENDS
        ? t("friends.nowFriends", { username: result.user.username })
        : t("friends.requestSent", { username: result.user.username })
    );
  };

  const copyLink = async () => {
    if (!me) return;
    await navigator.clipboard.writeText(friendLink(me.username));
    setCopied(true);
  };

  return (
    <SectionCard
      icon={UserPlus}
      title={t("friends.addTitle")}
      description={t("friends.addDescription")}
    >
      <form onSubmit={submit} className="flex gap-2">
        <Input
          value={username}
          onChange={(e) => setUsername(e.target.value)}
          placeholder={t("friends.usernamePlaceholder")}
          aria-label={t("friends.usernamePlaceholder")}
          maxLength={50}
          autoComplete="off"
        />
        <Button
          type="submit"
          size="lg"
          className="gap-2 shrink-0"
          disabled={!username.trim() || actions.isBusy("send", username.trim())}
        >
          {actions.isBusy("send", username.trim()) ? (
            <Loader2 className="w-4 h-4 animate-spin" />
          ) : (
            <UserPlus className="w-4 h-4" />
          )}
          {t("friends.send")}
        </Button>
      </form>
      {sent && (
        <p
          role="status"
          className="text-sm text-emerald-600 dark:text-emerald-400"
        >
          {sent}
        </p>
      )}
      <ErrorAlert code={actions.error} />

      <div className="space-y-1.5 border-t pt-4">
        <p className="text-sm font-medium">{t("friends.shareTitle")}</p>
        <p className="text-sm text-muted-foreground">
          {t("friends.shareDescription")}
        </p>
        <div className="flex gap-2">
          <Input
            readOnly
            value={me ? friendLink(me.username) : ""}
            aria-label={t("friends.shareTitle")}
            className="font-mono text-xs"
          />
          <Button
            type="button"
            variant="outline"
            size="lg"
            className="gap-2 shrink-0"
            onClick={copyLink}
            disabled={!me}
          >
            {copied ? (
              <Check className="w-4 h-4" />
            ) : (
              <Copy className="w-4 h-4" />
            )}
            {copied ? t("friends.copied") : t("friends.copyLink")}
          </Button>
        </div>
      </div>
    </SectionCard>
  );
}
