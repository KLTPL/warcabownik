import { useState } from "react";
import type { LucideIcon } from "lucide-react";
import { Loader2 } from "lucide-react";
import { useTranslation } from "react-i18next";
import { Button } from "@/components/ui/button";

interface ConfirmActionProps {
  icon: LucideIcon;
  /** Accessible name of the icon button, e.g. "Remove Bob". */
  label: string;
  confirmLabel: string;
  isBusy: boolean;
  onConfirm: () => void;
}

/** Icon button for a destructive action that asks once more before acting. */
export function ConfirmAction({
  icon: Icon,
  label,
  confirmLabel,
  isBusy,
  onConfirm,
}: ConfirmActionProps) {
  const { t } = useTranslation();
  const [confirming, setConfirming] = useState(false);

  if (!confirming) {
    return (
      <Button
        variant="ghost"
        size="icon"
        className="text-muted-foreground hover:text-destructive"
        aria-label={label}
        title={label}
        onClick={() => setConfirming(true)}
      >
        <Icon className="w-4 h-4" />
      </Button>
    );
  }

  return (
    <>
      <Button variant="ghost" size="sm" onClick={() => setConfirming(false)}>
        {t("friends.cancel")}
      </Button>
      <Button
        variant="destructive"
        size="sm"
        className="gap-1.5"
        onClick={onConfirm}
        disabled={isBusy}
      >
        {isBusy && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
        {confirmLabel}
      </Button>
    </>
  );
}
