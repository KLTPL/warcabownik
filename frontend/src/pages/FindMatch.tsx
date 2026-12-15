import { useNavigate } from "react-router-dom";
import { Clock, Loader2, Timer, X } from "lucide-react";
import { MATCHMAKING_TIME_CONTROL } from "@warcabownik/shared";
import { useTranslation } from "react-i18next";
import { Button } from "@/components/ui/button";
import { ErrorAlert } from "@/components/ErrorAlert";
import { RedirectToAuth } from "@/components/RedirectToAuth";
import { useAuth } from "@/context/auth-context";
import { useMatchmaking } from "@/hooks/useMatchmaking";
import { formatCountdown, useNow } from "@/hooks/useNow";
import { formatTimeControl } from "@/lib/timeControl";

/**
 * /play/match: waits in the matchmaking queue until paired with someone,
 * then goes to the game. Leaving the page leaves the queue.
 */
export function FindMatch() {
  const { isLoggedIn } = useAuth();
  if (!isLoggedIn) return <RedirectToAuth />;
  return <MatchLobby />;
}

function MatchLobby() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { phase, since, error, isCancelling, cancel } = useMatchmaking();
  const now = useNow();

  return (
    <div className="mx-auto max-w-md space-y-6">
      <header>
        <h1 className="text-3xl font-bold tracking-tight">
          {t("matchmaking.pageTitle")}
        </h1>
      </header>
      <p className="flex items-center gap-1.5 text-sm text-muted-foreground">
        <Timer className="size-4 shrink-0" />
        {t("matchmaking.timeControl", {
          time: formatTimeControl(MATCHMAKING_TIME_CONTROL),
          minutes: MATCHMAKING_TIME_CONTROL.initialMs / 60_000,
          seconds: MATCHMAKING_TIME_CONTROL.incrementMs / 1_000,
        })}
      </p>
      <section className="space-y-4 rounded-xl border bg-card p-6">
        {phase === "error" ? (
          <ErrorAlert code={error} />
        ) : (
          <div
            role="status"
            className="flex flex-col items-center gap-3 text-center"
          >
            <Loader2 className="size-8 animate-spin text-primary motion-reduce:animate-none" />
            <p className="font-heading text-xl font-semibold">
              {t("matchmaking.searching")}
            </p>
            {since !== null && (
              <p className="flex items-center gap-1.5 text-sm tabular-nums text-muted-foreground">
                <Clock className="size-4" />
                {t("matchmaking.elapsed", {
                  time: formatCountdown(now - since),
                })}
              </p>
            )}
          </div>
        )}
        {phase !== "error" && (
          <Button
            variant="outline"
            className="w-full"
            onClick={cancel}
            disabled={isCancelling}
          >
            {isCancelling ? (
              <Loader2 className="animate-spin motion-reduce:animate-none" />
            ) : (
              <X />
            )}
            {t("matchmaking.cancel")}
          </Button>
        )}
      </section>
      {phase === "error" && (
        <Button
          variant="outline"
          className="w-full"
          onClick={() => navigate("/")}
        >
          {t("common.backToDashboard")}
        </Button>
      )}
    </div>
  );
}
