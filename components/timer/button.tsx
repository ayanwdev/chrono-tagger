"use client";

import { Button } from "@headlessui/react";
import KbdShortcut from "../shortcut";

const CtrlButton = ({
  text,
  shortcut,
  action,
}: {
  text: string;
  shortcut: string;
  action: () => void;
}) => {
  return (
    <Button
      onClick={action}
      className={
        "cursor-pointer bg-zinc-800 p-2 pl-2 hover:bg-zinc-700 md:pl-4"
      }
    >
      <span>{text.toUpperCase()}</span>
      <KbdShortcut text={shortcut} />
    </Button>
  );
};

export default CtrlButton;
