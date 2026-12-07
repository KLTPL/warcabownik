import { Fingerprint, Loader2 } from "lucide-react";
import { useTranslation } from "react-i18next";
import { Button } from "@/components/ui/button";
import { ErrorAlert } from "@/components/ErrorAlert";
import { usePasskeyLogin } from "@/hooks/usePasskeyLogin";

/** "Sign in with a passkey"; renders nothing where WebAuthn is unavailable. */
export function PasskeySignInButton() {
  const { t } = useTranslation();
  const { isSupported, isLoading, error, signIn } = usePasskeyLogin();
  if (!isSupported) return null;

  return (
    <div className="space-y-3">
      <Button
        type="button"
        variant="outline"
        size="lg"
        className="w-full"
        onClick={() => void signIn()}
        disabled={isLoading}
      >
        {isLoading ? (
          <Loader2 className="animate-spin motion-reduce:animate-none" />
        ) : (
          <Fingerprint />
        )}
        {t("auth.signInWithPasskey")}
      </Button>
      <ErrorAlert code={error} />
    </div>
  );
}
