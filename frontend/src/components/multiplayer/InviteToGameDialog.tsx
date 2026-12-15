import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { useNavigate } from "react-router-dom";
import { Loader2 } from "lucide-react";
import { useTranslation } from "react-i18next";
import { Button } from "@/components/ui/button";
import { ErrorAlert } from "@/components/ErrorAlert";
import { SidePicker } from "@/components/SidePicker";
import { TimeControlPicker } from "@/components/multiplayer/TimeControlPicker";
import { useGameInviteActions } from "@/hooks/useGameInviteActions";
import { gameInvitePath } from "@/lib/gameInviteLink";
import type { TimeControl } from "@warcabownik/shared";
import { InviteSide } from "../../api/models";
import type { PublicUserDto } from "../../api/models";

const SIDES = [InviteSide.WHITE, InviteSide.BLACK, InviteSide.RANDOM] as const;

interface InviteToGameDialogProps {
  /** The friend to invite; without one, the dialog creates a link invite. */
  friend?: PublicUserDto;
  /** Renders the control that opens the dialog. */
  trigger: (open: () => void) => ReactNode;
}

/**
 * Native modal <dialog>: pick a side, send the invite, then wait for the
 * answer on the invite's page.
 */
export function InviteToGameDialog({
  friend,
  trigger,
}: InviteToGameDialogProps) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const actions = useGameInviteActions();
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [isOpen, setIsOpen] = useState(false);
  const [side, setSide] = useState<InviteSide>(InviteSide.RANDOM);
  const [timeControl, setTimeControl] = useState<TimeControl | null>(null);
  const titleId = useId();
  const descriptionId = useId();
  const cancelFormId = useId();
  const isBusy = actions.isBusy("create", friend?.id ?? "link");

  const open = () => {
    setSide(InviteSide.RANDOM);
    setTimeControl(null);
    setIsOpen(true);
  };

  useEffect(() => {
    const dialog = dialogRef.current;
    if (isOpen && dialog && !dialog.open) dialog.showModal();
  }, [isOpen]);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const invite = await actions.create(side, friend?.id, timeControl);
    if (!invite) return;
    dialogRef.current?.close();
    navigate(gameInvitePath(invite.id));
  };

  return (
    <>
      {trigger(open)}
      <dialog
        ref={dialogRef}
        aria-labelledby={titleId}
        aria-describedby={descriptionId}
        closedby="any"
        onClose={() => setIsOpen(false)}
        className="m-auto w-[calc(100%-2rem)] max-w-md rounded-xl border bg-card p-6 text-card-foreground shadow-lg overscroll-contain backdrop:overflow-hidden backdrop:overscroll-contain backdrop:bg-black/60"
      >
        {/* Cancel submits this form: method="dialog" closes without JS. */}
        <form id={cancelFormId} method="dialog" />
        <form onSubmit={(e) => void submit(e)} className="space-y-4">
          <div className="space-y-1">
            <h2 id={titleId} className="text-xl font-semibold">
              {friend
                ? t("invites.dialogTitleFriend", { username: friend.username })
                : t("invites.dialogTitleLink")}
            </h2>
            <p id={descriptionId} className="text-sm text-muted-foreground">
              {friend
                ? t("invites.dialogDescriptionFriend", {
                    username: friend.username,
                  })
                : t("invites.dialogDescriptionLink")}
            </p>
          </div>

          <div className="space-y-1.5">
            <p className="text-sm font-semibold">{t("invites.chooseSide")}</p>
            <SidePicker
              value={side}
              onChange={setSide}
              options={SIDES}
              label={t("invites.chooseSide")}
            />
          </div>

          <div className="space-y-1.5">
            <p className="text-sm font-semibold">{t("invites.timeControl")}</p>
            <TimeControlPicker
              value={timeControl}
              onChange={setTimeControl}
              label={t("invites.timeControl")}
            />
          </div>

          <ErrorAlert code={actions.error} />

          <div className="flex justify-end gap-2">
            <Button
              type="submit"
              form={cancelFormId}
              variant="ghost"
              formNoValidate
            >
              {t("invites.cancel")}
            </Button>
            <Button type="submit" className="gap-2" disabled={isBusy}>
              {isBusy && (
                <Loader2 className="animate-spin motion-reduce:animate-none" />
              )}
              {friend ? t("invites.send") : t("invites.createLinkSubmit")}
            </Button>
          </div>
        </form>
      </dialog>
    </>
  );
}
