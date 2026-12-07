import { useState } from "react";
import { Navigate } from "react-router-dom";
import { Check, Loader2, X } from "lucide-react";
import { useTranslation } from "react-i18next";
import { Badge } from "@/components/ui/badge";
import { SectionCard } from "@/components/SectionCard";
import { useAuth } from "@/context/auth-context";
import { RecoveryCodesPanel } from "@/components/security/RecoveryCodesPanel";
import { TotpManage } from "@/components/security/TotpManage";
import { TotpSetupFlow } from "@/components/security/TotpSetupFlow";
import { PasskeysCard } from "@/components/security/PasskeysCard";
import { useMfaControllerGetSecurityStatus } from "../api/endpoints/auth/auth";

export function Security() {
  const { isLoggedIn } = useAuth();
  if (!isLoggedIn) return <Navigate to="/auth" replace />;
  return <SecuritySettings />;
}

function SecuritySettings() {
  const { t } = useTranslation();
  const { data: status, isLoading, refetch } = useMfaControllerGetSecurityStatus();
  // Codes just issued by enable/regenerate; shown until the user confirms.
  const [newCodes, setNewCodes] = useState<string[] | null>(null);

  const finishShowingCodes = () => {
    setNewCodes(null);
    void refetch();
  };

  const renderTotpBody = () => {
    if (isLoading || !status) {
      return <Loader2 className="w-5 h-5 animate-spin text-muted-foreground" />;
    }
    if (newCodes) {
      return <RecoveryCodesPanel codes={newCodes} onDone={finishShowingCodes} />;
    }
    if (status.totpEnabled) {
      return (
        <TotpManage
          recoveryCodesRemaining={status.recoveryCodesRemaining}
          onRecoveryCodes={setNewCodes}
          onDisabled={() => void refetch()}
        />
      );
    }
    return <TotpSetupFlow onEnabled={setNewCodes} />;
  };

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <header className="space-y-1">
        <h1 className="text-3xl font-bold tracking-tight">{t("nav.security")}</h1>
        <p className="text-muted-foreground">{t("security.pageDescription")}</p>
      </header>

      <SectionCard
        title={t("security.totpTitle")}
        description={t("security.totpDescription")}
        aside={
          status && (
            <Badge variant={status.totpEnabled ? "default" : "outline"}>
              {status.totpEnabled ? (
                <Check data-icon="inline-start" />
              ) : (
                <X data-icon="inline-start" />
              )}
              {status.totpEnabled ? t("security.on") : t("security.off")}
            </Badge>
          )
        }
      >
        {renderTotpBody()}
      </SectionCard>

      <PasskeysCard />
    </div>
  );
}
