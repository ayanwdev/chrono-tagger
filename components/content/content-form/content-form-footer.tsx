"use client";

import { Button } from "@headlessui/react";
import { cn } from "cn";
import KbdShortcut from "@/components/shortcut";
import {
  dialogButtonClassName,
  dialogFooterClassName,
  primaryButtonClassName,
  quietButtonClassName,
} from "@/app/tags/_components/ui";

type ContentFormFooterProps = {
  cancelLabel?: string;
  cancelShortcut?: string;
  submitLabel?: string;
  submitShortcut?: string;
  onCancel: () => void;
  busy?: boolean;
  submitDisabled?: boolean;
};

export const ContentFormFooter = ({
  cancelLabel = "CANCEL",
  cancelShortcut = "ESC",
  submitLabel = "SAVE",
  submitShortcut = "CTRL+ENTER",
  onCancel,
  busy,
  submitDisabled,
}: ContentFormFooterProps) => (
  <div className={cn(dialogFooterClassName, "flex-col sm:flex-row")}>
    <Button
      type="button"
      onClick={onCancel}
      className={cn(quietButtonClassName, dialogButtonClassName)}
    >
      {cancelLabel}
      {cancelShortcut ? <KbdShortcut text={cancelShortcut} /> : null}
    </Button>
    <Button
      type="submit"
      disabled={busy || submitDisabled}
      className={cn(primaryButtonClassName, dialogButtonClassName)}
    >
      {busy ? "SAVING..." : submitLabel}
      {submitShortcut ? <KbdShortcut text={submitShortcut} /> : null}
    </Button>
  </div>
);
