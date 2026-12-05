"use client";

import { useState, type ReactNode } from "react";
import { cn } from "cn";
import Shortcut from "@/components/shortcut";
import { errorMessage } from "@/components/utils";
import {
  ErrorBanner,
  Modal,
  dialogButtonClassName,
  dialogFooterClassName,
  primaryButtonClassName,
  quietButtonClassName,
} from "@/components/ui";

type ConfirmDialogProps = {
  open: boolean;
  title: string;
  description: ReactNode;
  confirmLabel: string;
  onConfirm: () => Promise<void>;
  onClose: () => void;
};

const ConfirmDialog = ({
  open,
  title,
  description,
  confirmLabel,
  onConfirm,
  onClose,
}: ConfirmDialogProps) => {
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleClose = () => {
    if (!pending) {
      setError(null);
      onClose();
    }
  };

  const confirm = async () => {
    if (pending) {
      return;
    }

    setPending(true);
    setError(null);

    try {
      await onConfirm();
      onClose();
    } catch (err) {
      setError(errorMessage(err, "Could not complete this action."));
    } finally {
      setPending(false);
    }
  };

  return (
    <Modal
      open={open}
      title={title}
      onClose={handleClose}
      closeLabel="ESC"
      closeKeybind={null}
    >
      <div className="flex flex-col gap-4">
        {error ? (
          <ErrorBanner message={error} onRetry={() => void confirm()} />
        ) : null}
        <div className="text-sm text-foreground/60 uppercase">
          {description}
        </div>
        <div className={dialogFooterClassName}>
          <button
            type="button"
            onClick={handleClose}
            disabled={pending}
            className={cn(quietButtonClassName, dialogButtonClassName)}
          >
            cancel <Shortcut id="dialog.close" />
          </button>
          <button
            type="button"
            onClick={() => void confirm()}
            disabled={pending}
            className={cn(
              primaryButtonClassName,
              dialogButtonClassName,
              "hover:bg-red-700",
            )}
          >
            {pending ? "deleting..." : confirmLabel}
          </button>
        </div>
      </div>
    </Modal>
  );
};

export default ConfirmDialog;
