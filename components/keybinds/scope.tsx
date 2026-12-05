"use client";

import { useContext, useEffect, useId, useMemo, type ReactNode } from "react";
import { KeybindContext, type ScopeName } from "./context";

type KeybindScopeProps = {
  name: ScopeName;
  children: ReactNode;
};

/**
 * Pushes a scope instance onto the provider's stack while mounted. Bindings
 * registered inside it only fire while it is the topmost scope.
 */
export function KeybindScope({ name, children }: KeybindScopeProps) {
  const parent = useContext(KeybindContext);

  if (!parent) {
    throw new Error("KeybindScope must be used within a KeybindProvider");
  }

  const instanceId = useId();
  const scopeId = `${name}:${instanceId}`;

  useEffect(() => {
    parent.pushScope({ id: scopeId, name });

    return () => {
      parent.popScope(scopeId);
    };
  }, [parent, scopeId, name]);

  const value = useMemo(
    () => ({ ...parent, scopeId, scopeName: name }),
    [parent, scopeId, name],
  );

  return (
    <KeybindContext.Provider value={value}>{children}</KeybindContext.Provider>
  );
}
