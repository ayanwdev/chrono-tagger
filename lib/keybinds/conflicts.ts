import { parseKeys } from "./parse";
import { KEYBINDS, type KeybindDef, type KeybindScope } from "./registry";

export type KeybindConflict = {
  keys: string;
  scope: KeybindScope;
  context: string;
  ids: string[];
};

export function normalizeKeys(keys: string): string {
  const parsed = parseKeys(keys);
  const parts: string[] = [];

  if (parsed.ctrl) {
    parts.push("ctrl");
  }

  if (parsed.meta) {
    parts.push("meta");
  }

  if (parsed.alt) {
    parts.push("alt");
  }

  if (parsed.shift) {
    parts.push("shift");
  }

  parts.push(parsed.key);

  return parts.join("+");
}

/**
 * Two bindings conflict when they use the same normalized keys in the same
 * scope and context. A global binding conflicts with any binding on the same
 * keys, because it fires everywhere.
 *
 * Page bindings are grouped by `context`, so the stats `1`/`2` and tags
 * `1`/`2` tabs do not conflict even though both are page scoped.
 */
export function findConflicts(
  registry: Readonly<Record<string, KeybindDef>> = KEYBINDS,
): KeybindConflict[] {
  const entries = Object.entries(registry);
  const conflicts: KeybindConflict[] = [];
  const seen = new Set<string>();

  const add = (
    keys: string,
    scope: KeybindScope,
    context: string,
    ids: string[],
  ) => {
    const sorted = [...ids].sort();
    const signature = `${scope}:${context}:${keys}:${sorted.join(",")}`;

    if (seen.has(signature)) {
      return;
    }

    seen.add(signature);
    conflicts.push({ keys, scope, context, ids: sorted });
  };

  for (const [id, def] of entries) {
    const keys = normalizeKeys(def.keys);

    if (def.scope === "global") {
      for (const [otherId, otherDef] of entries) {
        if (otherId === id) {
          continue;
        }

        if (normalizeKeys(otherDef.keys) === keys) {
          add(keys, "global", "global", [id, otherId]);
        }
      }

      continue;
    }

    const context = def.context ?? def.scope;

    for (const [otherId, otherDef] of entries) {
      if (otherId === id) {
        continue;
      }

      if (otherDef.scope !== def.scope) {
        continue;
      }

      if ((otherDef.context ?? otherDef.scope) !== context) {
        continue;
      }

      if (normalizeKeys(otherDef.keys) === keys) {
        add(keys, def.scope, context, [id, otherId]);
      }
    }
  }

  return conflicts;
}
