import { WifiOff } from "lucide-react";
import { useTranslation } from "react-i18next";
import { useNow } from "@/hooks/useNow";

/** Countdown while the PvP opponent is away; ticks on its own, not the board. */
export function OpponentAwayBanner({ until }: { until: number }) {
  const { t } = useTranslation();
  const now = useNow();
  const seconds = Math.max(0, Math.ceil((until - now) / 1000));

  return (
    <div
      role="status"
      className="flex items-center gap-2.5 rounded-xl border border-l-4 border-l-primary bg-card px-4 py-3 text-sm"
    >
      <WifiOff className="size-4 shrink-0 text-primary" aria-hidden />
      <span>{t("game.opponentAway", { seconds })}</span>
    </div>
  );
}
