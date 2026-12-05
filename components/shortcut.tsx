"use client";

import { useKeybindHint } from "@/components/keybinds/use-keybind";
import type { KeybindId } from "@/lib/keybinds/registry";

type ShortcutProps = {
  id: KeybindId;
};

/**
 * Renders the hint for a registry binding. Hidden on small/touch screens,
 * matching the app's existing behaviour.
 */
const Shortcut = ({ id }: ShortcutProps) => {
  const hint = useKeybindHint(id);

  return (
    <span className="hidden px-2 leading-none text-zinc-500 md:inline-flex md:items-center">
      {"[" + hint + "]"}
    </span>
  );
};

export default Shortcut;
