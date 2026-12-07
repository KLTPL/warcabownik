import { Navigate, Link } from "react-router-dom";
import { Loader2, KeyRound } from "lucide-react";
import { useTranslation } from "react-i18next";
import { Button } from "@/components/ui/button";
import { buttonVariants } from "@/components/ui/button-variants";
import { ErrorAlert } from "@/components/ErrorAlert";
import { OtpInput } from "@/components/OtpInput";
import { RecoveryCodeInput } from "@/components/RecoveryCodeInput";
import { useTwoFactorChallenge } from "@/hooks/useTwoFactorChallenge";

export function TwoFactor() {
  const {
    mfaToken,
    code,
    setCode,
    useRecoveryCode,
    toggleRecoveryCode,
    error,
    challengeExpired,
    isLoading,
    submitCode,
    handleSubmit,
  } = useTwoFactorChallenge();

  const { t } = useTranslation();

  if (!mfaToken) return <Navigate to="/auth" replace />;

  return (
    <div className="mx-auto w-full max-w-sm space-y-6">
      <header className="space-y-1">
        <h1 className="text-3xl font-bold tracking-tight">{t("twoFactor.title")}</h1>
        <p className="text-muted-foreground">
          {useRecoveryCode
            ? t("twoFactor.descriptionRecovery")
            : t("twoFactor.descriptionTotp")}
        </p>
      </header>

      <section className="space-y-4 rounded-xl border bg-card p-6">
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="flex flex-col items-center gap-3">
            <label htmlFor="code" className="text-sm font-medium">
              {useRecoveryCode ? t("twoFactor.recoveryCodeLabel") : t("twoFactor.codeLabel")}
            </label>
            {useRecoveryCode ? (
              <RecoveryCodeInput
                id="code"
                value={code}
                onChange={setCode}
                disabled={challengeExpired}
                autoFocus
              />
            ) : (
              <OtpInput
                id="code"
                value={code}
                onChange={setCode}
                onComplete={(value) => void submitCode(value)}
                disabled={challengeExpired}
                autoFocus
              />
            )}
          </div>

          <ErrorAlert code={error} />

          {challengeExpired ? (
            <Link to="/auth" className={buttonVariants({ size: "lg", className: "w-full" })}>
              {t("twoFactor.backToSignIn")}
            </Link>
          ) : (
            <Button type="submit" size="lg" className="w-full" disabled={isLoading}>
              {isLoading ? (
                <>
                  <Loader2 className="animate-spin" />
                  {t("auth.processing")}
                </>
              ) : (
                t("twoFactor.verify")
              )}
            </Button>
          )}
        </form>

        {!challengeExpired && (
          <Button
            type="button"
            variant="link"
            className="w-full"
            onClick={toggleRecoveryCode}
          >
            <KeyRound />
            {useRecoveryCode
              ? t("twoFactor.useAuthenticator")
              : t("twoFactor.useRecoveryCode")}
          </Button>
        )}
      </section>
    </div>
  );
}
