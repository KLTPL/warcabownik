import { Toast } from "@base-ui/react/toast";
import { X } from "lucide-react";
import { useTranslation } from "react-i18next";
import { buttonVariants } from "@/components/ui/button-variants";

/**
 * Renders toasts queued through `Toast.useToastManager().add()`. Must sit
 * inside `<Toast.Provider>`.
 */
export function Toaster() {
  const { toasts } = Toast.useToastManager();
  const { t } = useTranslation();

  return (
    <Toast.Portal>
      <Toast.Viewport className="fixed bottom-4 right-4 left-4 sm:left-auto z-[100] flex flex-col gap-2 sm:w-80 outline-none">
        {toasts.map((toast) => (
          <Toast.Root
            key={toast.id}
            toast={toast}
            className="relative rounded-xl border bg-card p-4 pr-10 shadow-lg transition-[opacity,translate] duration-200 data-[starting-style]:translate-y-2 data-[starting-style]:opacity-0 data-[ending-style]:opacity-0"
          >
            <Toast.Title className="text-sm font-semibold" />
            <Toast.Description className="mt-0.5 text-sm text-muted-foreground" />
            {toast.actionProps && (
              <Toast.Action
                className={buttonVariants({ size: "sm", className: "mt-3" })}
              />
            )}
            <Toast.Close
              aria-label={t("common.closeNotification")}
              className="absolute top-2 right-2 rounded-md p-1 text-muted-foreground hover:text-foreground"
            >
              <X className="w-4 h-4" />
            </Toast.Close>
          </Toast.Root>
        ))}
      </Toast.Viewport>
    </Toast.Portal>
  );
}
