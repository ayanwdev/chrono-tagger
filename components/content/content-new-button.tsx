"use client";

import { Button } from "@headlessui/react";
import { cn } from "cn";
import { primaryButtonClassName } from "@/components/ui";
import Shortcut from "@/components/shortcut";
import type { KeybindId } from "@/lib/keybinds/registry";

type ContentNewButtonProps = {
  label?: string;
  keybind?: KeybindId;
  onClick: () => void;
  disabled?: boolean;
};

export const ContentNewButton = ({
  label = "new",
  keybind = "content.new",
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
      {label} <Shortcut id={keybind} />
    </Button>
  );
};
