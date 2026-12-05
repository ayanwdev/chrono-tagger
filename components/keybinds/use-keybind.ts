"use client";

import { useContext, useEffect, useRef } from "react";
import { formatKeys } from "@/lib/keybinds/format";
import {
  KEYBINDS,
  type KeybindDef,
  type KeybindId,
} from "@/lib/keybinds/registry";
import { KeybindContext } from "./context";

type UseKeybindOptions = {
  enabled?: boolean;
};

export function useKeybind(
  id: KeybindId,
  handler: () => void,
  { enabled = true }: UseKeybindOptions = {},
) {
  const context = useContext(KeybindContext);

  if (!context) {
    throw new Error("useKeybind must be used within a KeybindProvider");
  }

  const handlerRef = useRef(handler);

  useEffect(() => {
    handlerRef.current = handler;
  }, [handler]);

  useEffect(() => {
    if (!enabled) {
      return;
    }

    const definition: KeybindDef = KEYBINDS[id];

    if (definition.displayOnly) {
      return;
    }

    const scopeId = definition.scope === "global" ? "global" : context.scopeId;

    return context.register(scopeId, id, () => handlerRef.current());
  }, [context, id, enabled]);
}

export function useKeybindHint(id: KeybindId): string {
  return formatKeys(KEYBINDS[id].keys);
}
