import { useEffect, useState } from "react";
import { Loader2 } from "lucide-react";
import { useTranslation } from "react-i18next";
import { SectionCard } from "@/components/SectionCard";
import { ErrorAlert } from "@/components/ErrorAlert";
import { LoadError } from "@/components/LoadError";
import { AddPasskeyDialog } from "@/components/security/AddPasskeyDialog";
import { PasskeyListItem } from "@/components/security/PasskeyListItem";
import { usePasskeySupport } from "@/hooks/usePasskeySupport";
import { getApiErrorCode } from "@/lib/apiError";
import { syncAcceptedPasskeys } from "@/lib/passkey";
import {
  usePasskeyControllerList,
  usePasskeyControllerRemove,
  usePasskeyControllerRename,
} from "../../api/endpoints/auth/auth";

/** Security-page card: list, add, rename and remove passkeys. */
export function PasskeysCard() {
  const { t } = useTranslation();
  const support = usePasskeySupport();
  const { data, isLoading, isError, refetch } = usePasskeyControllerList();
  const removeMutation = usePasskeyControllerRemove();
  const renameMutation = usePasskeyControllerRename();
  const [error, setError] = useState<string | null>(null);

  // On load and after every change, tell the password manager which passkeys
  // still exist, so it stops offering ones deleted here or elsewhere.
  useEffect(() => {
    if (data) void syncAcceptedPasskeys(data);
  }, [data]);

  const remove = async (id: string) => {
    setError(null);
    try {
      await removeMutation.mutateAsync({ id });
      await refetch();
    } catch (err) {
      setError(getApiErrorCode(err));
    }
  };

  const rename = async (id: string, name: string) => {
    await renameMutation.mutateAsync({ id, data: { name } });
    await refetch();
  };

  const renderList = () => {
    if (isError) return <LoadError onRetry={() => void refetch()} />;
    if (isLoading || !data) {
      return <Loader2 className="w-5 h-5 animate-spin text-muted-foreground" />;
    }
    if (data.passkeys.length === 0) {
      return <p className="text-sm text-muted-foreground">{t("security.noPasskeys")}</p>;
    }
    return (
      <ul className="divide-y">
        {data.passkeys.map((passkey) => (
          <PasskeyListItem
            key={passkey.id}
            passkey={passkey}
            isRemoving={removeMutation.isPending && removeMutation.variables?.id === passkey.id}
            onRemove={(id) => void remove(id)}
            onRename={rename}
          />
        ))}
      </ul>
    );
  };

  const renderAdd = () => {
    if (!support) return null;
    if (!support.available) {
      return <p className="text-sm text-muted-foreground">{t("security.passkeysUnsupported")}</p>;
    }
    return <AddPasskeyDialog onAdded={() => void refetch()} />;
  };

  return (
    <SectionCard
      title={t("security.passkeysTitle")}
      description={t("security.passkeysDescription")}
    >
      {renderList()}
      {renderAdd()}
      <ErrorAlert code={error} />
    </SectionCard>
  );
}
