export type ScopeName = "page" | "dialog";

export type ScopeInstance = {
  id: string;
  name: ScopeName;
};

/** The root scope. Always present, and active when no dialog is mounted. */
export const PAGE_SCOPE: ScopeInstance = { id: "page", name: "page" };

export function pushScope(
  stack: readonly ScopeInstance[],
  scope: ScopeInstance,
): ScopeInstance[] {
  return [...stack, scope];
}

export function popScope(
  stack: readonly ScopeInstance[],
  scopeId: string,
): ScopeInstance[] {
  return stack.filter((scope) => scope.id !== scopeId);
}

/** The topmost dialog scope, or the page scope when none is mounted. */
export function activeScope(stack: readonly ScopeInstance[]): ScopeInstance {
  return stack.length > 0 ? stack[stack.length - 1]! : PAGE_SCOPE;
}

/** Scope maps to consult for an event: the active scope, then global. */
export function scopeIdsFor(active: ScopeInstance): string[] {
  return [active.id, "global"];
}
