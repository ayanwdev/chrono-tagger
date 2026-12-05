"use client";

import { useCallback, useEffect, useMemo, useRef, type ReactNode } from "react";
import { findConflicts } from "@/lib/keybinds/conflicts";
import { shouldFire, shouldPreventSuppressed } from "@/lib/keybinds/match";
import {
  KEYBINDS,
  type KeybindDef,
  type KeybindId,
} from "@/lib/keybinds/registry";
import {
  PAGE_SCOPE,
  activeScope,
  popScope as popScopeFromStack,
  pushScope as pushScopeToStack,
  scopeIdsFor,
  type ScopeInstance,
} from "@/lib/keybinds/scopes";
import {
  KeybindContext,
  type KeybindContextValue,
  type KeybindHandler,
} from "./context";

if (process.env.NODE_ENV === "development") {
  const conflicts = findConflicts();

  if (conflicts.length > 0) {
    console.error("[keybinds] registry conflicts", conflicts);
  }
}

/**
 * Owns the single `keydown` listener, the registration maps and the scope
 * stack. Registrations live in refs, so adding or removing a binding never
 * re-renders the tree.
 */
export function KeybindProvider({ children }: { children: ReactNode }) {
  const registrationsRef = useRef(
    new Map<string, Map<KeybindId, KeybindHandler>>(),
  );
  const scopeStackRef = useRef<ScopeInstance[]>([]);

  const register = useCallback(
    (scopeId: string, id: KeybindId, handler: KeybindHandler) => {
      let scope = registrationsRef.current.get(scopeId);

      if (!scope) {
        scope = new Map();
        registrationsRef.current.set(scopeId, scope);
      }

      if (process.env.NODE_ENV === "development" && scope.has(id)) {
        console.warn(
          `[keybinds] duplicate registration for "${id}" in scope "${scopeId}"; the latest handler wins`,
        );
      }

      scope.set(id, handler);

      return () => {
        const current = registrationsRef.current.get(scopeId);

        if (current?.get(id) === handler) {
          current.delete(id);

          if (current.size === 0) {
            registrationsRef.current.delete(scopeId);
          }
        }
      };
    },
    [],
  );

  const pushScope = useCallback((scope: ScopeInstance) => {
    scopeStackRef.current = pushScopeToStack(scopeStackRef.current, scope);
  }, []);

  const popScope = useCallback((scopeId: string) => {
    scopeStackRef.current = popScopeFromStack(scopeStackRef.current, scopeId);
    registrationsRef.current.delete(scopeId);
  }, []);

  const getActiveScope = useCallback(
    () => activeScope(scopeStackRef.current),
    [],
  );

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const active = getActiveScope();
      const context = {
        activeScope: active.name,
        hasDialog: active.name === "dialog",
        target: event.target,
      };
      const scopeIds = scopeIdsFor(active);

      for (const scopeId of scopeIds) {
        const scope = registrationsRef.current.get(scopeId);

        if (!scope) {
          continue;
        }

        for (const [id, handler] of scope) {
          const definition = KEYBINDS[id];

          if (!definition) {
            continue;
          }

          const isGlobal = definition.scope === "global";

          if (isGlobal !== (scopeId === "global")) {
            continue;
          }

          if (!shouldFire(event, definition, context)) {
            continue;
          }

          event.preventDefault();
          handler();
          return;
        }
      }

      // The app may claim a combo that this scope or the input policy
      // suppresses. Cancel the browser's default action anyway, so ctrl+r
      // never reloads. Only bindings registered by mounted pages and dialogs
      // count, so a shortcut from another page does not hijack the browser.
      if (!event.defaultPrevented) {
        const claimed = new Set<KeybindDef>();

        for (const scope of registrationsRef.current.values()) {
          for (const id of scope.keys()) {
            const definition = KEYBINDS[id];

            if (definition) {
              claimed.add(definition);
            }
          }
        }

        if (shouldPreventSuppressed(event, claimed)) {
          event.preventDefault();
        }
      }
    };

    document.addEventListener("keydown", onKeyDown);

    return () => {
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [getActiveScope]);

  const value = useMemo<KeybindContextValue>(
    () => ({
      scopeId: PAGE_SCOPE.id,
      scopeName: PAGE_SCOPE.name,
      register,
      pushScope,
      popScope,
      getActiveScope,
    }),
    [register, pushScope, popScope, getActiveScope],
  );

  return (
    <KeybindContext.Provider value={value}>{children}</KeybindContext.Provider>
  );
}
