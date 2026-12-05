"use client";

import { Button } from "@headlessui/react";
import { cn } from "cn";
import type { KeybindId } from "@/lib/keybinds/registry";
import Shortcut from "../shortcut";

const CtrlButton = ({
  text,
  keybind,
  action,
  disabled,
}: {
  text: string;
  keybind: KeybindId;
  action: () => void;
  disabled?: boolean;
}) => {
  return (
    <Button
      onClick={action}
      disabled={disabled}
      className={cn(
        "cursor-pointer bg-zinc-800 p-2 pl-2 hover:bg-zinc-700 md:pl-4",
        "disabled:cursor-not-allowed disabled:opacity-50 disabled:hover:bg-zinc-800",
      )}
    >
      <span>{text.toUpperCase()}</span>
      <Shortcut id={keybind} />
    </Button>
  );
};

export default CtrlButton;
