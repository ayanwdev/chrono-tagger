"use client";

import { Button } from "@headlessui/react";
import { cn } from "cn";
import { primaryButtonClassName } from "@/app/tags/_components/ui";
import KbdShortcut from "@/components/shortcut";

type ContentNewButtonProps = {
  label?: string;
  shortcut?: string;
  onClick: () => void;
  disabled?: boolean;
};

export const ContentNewButton = ({
  label = "new",
  shortcut = "n",
  onClick,
  disabled,
}: ContentNewButtonProps) => {
  return (
    <Button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className={cn(
        primaryButtonClassName,
        "h-11 shrink-0 justify-center whitespace-nowrap md:h-9",
      )}
    >
      {label} <KbdShortcut text={shortcut} />
    </Button>
  );
};
