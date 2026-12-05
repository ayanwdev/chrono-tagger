"use client";

import { createContext } from "react";
import type { KeybindId } from "@/lib/keybinds/registry";
import type { ScopeInstance, ScopeName } from "@/lib/keybinds/scopes";

export type { ScopeInstance, ScopeName };

export type KeybindHandler = () => void;

export type KeybindContextValue = {
  scopeId: string;
  scopeName: ScopeName;
  register: (
    scopeId: string,
    id: KeybindId,
    handler: KeybindHandler,
  ) => () => void;
  pushScope: (scope: ScopeInstance) => void;
  popScope: (scopeId: string) => void;
  getActiveScope: () => ScopeInstance;
};

export const KeybindContext = createContext<KeybindContextValue | null>(null);
