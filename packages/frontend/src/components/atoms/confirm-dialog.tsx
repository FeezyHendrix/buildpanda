import { type ReactNode } from "react";
import { DIALOG_BACKDROP, DIALOG_POPUP_MOTION, DIALOG_TITLE } from "@/components/atoms/dialog-motion";
import { AlertDialog } from "@base-ui/react/alert-dialog";
import { cn } from "@/lib/utils";
import { Button } from "@/components/atoms/button";

interface ConfirmDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onConfirm: () => void;
  title: string;
  description?: string;
  confirmLabel?: string;
  cancelLabel?: string;
  variant?: "danger" | "default";
  // When provided, the confirm button shows a busy state and the dialog stays
  // open while the action runs; the caller closes it on success/error.
  loading?: boolean;
  children?: ReactNode;
}

function ConfirmDialog({
  open,
  onOpenChange,
  onConfirm,
  title,
  description,
  confirmLabel = "Confirm",
  cancelLabel = "Cancel",
  variant = "default",
  loading,
}: ConfirmDialogProps) {
  return (
    <AlertDialog.Root open={open} onOpenChange={onOpenChange}>
      <AlertDialog.Portal>
        <AlertDialog.Backdrop
          className={cn(
            DIALOG_BACKDROP,
            "z-50",
          )}
        />
        <AlertDialog.Popup
          className={cn(
            "fixed top-1/2 left-1/2 z-50 w-[430px] max-w-[calc(100vw-2rem)] -translate-x-1/2 -translate-y-1/2 border border-[#EBEBEB] bg-white p-6 shadow-xl outline-none",
            DIALOG_POPUP_MOTION,
          )}
        >
          <AlertDialog.Title className={DIALOG_TITLE}>
            {title}
          </AlertDialog.Title>
          {description && (
            <AlertDialog.Description className="mt-2 text-[13px] leading-5 text-[#767676] text-pretty">
              {description}
            </AlertDialog.Description>
          )}
          <div className="mt-6 flex w-full gap-3">
            <AlertDialog.Close
              render={
                <Button
                  type="button"
                  variant="outline"
                  size="lg"
                  className="flex-1"
                  disabled={!!loading}
                >
                  {cancelLabel}
                </Button>
              }
            />
            <Button
              type="button"
              variant={variant === "danger" ? "danger" : "primary"}
              size="lg"
              loading={loading}
              className="flex-1"
              onClick={() => {
                onConfirm();
                if (loading === undefined) onOpenChange(false);
              }}
            >
              {confirmLabel}
            </Button>
          </div>
        </AlertDialog.Popup>
      </AlertDialog.Portal>
    </AlertDialog.Root>
  );
}

export { ConfirmDialog, type ConfirmDialogProps };
