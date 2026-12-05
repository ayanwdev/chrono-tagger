"use client";

import { Button } from "@headlessui/react";
import { cn } from "cn";
import Shortcut from "@/components/shortcut";
import {
  dialogButtonClassName,
  dialogFooterClassName,
  primaryButtonClassName,
  quietButtonClassName,
} from "@/components/ui";

type ContentFormFooterProps = {
  cancelLabel?: string;
  submitLabel?: string;
  onCancel: () => void;
  busy?: boolean;
  submitDisabled?: boolean;
};

export const ContentFormFooter = ({
  cancelLabel = "CANCEL",
  submitLabel = "SAVE",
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
      <Shortcut id="dialog.close" />
    </Button>
    <Button
      type="submit"
      disabled={busy || submitDisabled}
      className={cn(primaryButtonClassName, dialogButtonClassName)}
    >
      {busy ? "SAVING..." : submitLabel}
      <Shortcut id="dialog.save" />
    </Button>
  </div>
);
