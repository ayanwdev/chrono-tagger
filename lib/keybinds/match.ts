import {
  normalizeKeyName,
  parseKeys,
  SHIFTED_SYMBOLS,
  type ParsedKeys,
} from "./parse";
import type { KeybindDef } from "./registry";

export type KeyboardEventLike = Pick<
  KeyboardEvent,
  | "key"
  | "ctrlKey"
  | "metaKey"
  | "altKey"
  | "shiftKey"
  | "repeat"
  | "defaultPrevented"
  | "isComposing"
  | "keyCode"
  | "target"
>;

export type FireContext = {
  activeScope: "page" | "dialog";
  hasDialog: boolean;
  target: EventTarget | null;
};

export function isTypingTarget(target: EventTarget | null): boolean {
  if (!target || typeof target !== "object") {
    return false;
  }

  const element = target as {
    isContentEditable?: boolean;
    tagName?: string;
  };

  return (
    Boolean(element.isContentEditable) ||
    element.tagName === "INPUT" ||
    element.tagName === "TEXTAREA" ||
    element.tagName === "SELECT"
  );
}

function eventKeyName(key: string): string {
  const normalized = normalizeKeyName(key);
  return SHIFTED_SYMBOLS[normalized] ?? normalized;
}

export function matchesEvent(
  event: KeyboardEventLike,
  parsed: ParsedKeys,
): boolean {
  if (event.ctrlKey !== parsed.ctrl) {
    return false;
  }

  if (event.metaKey !== parsed.meta) {
    return false;
  }

  if (event.altKey !== parsed.alt) {
    return false;
  }

  if (event.shiftKey !== parsed.shift) {
    return false;
  }

  return eventKeyName(event.key) === parsed.key;
}

const RESERVED_IN_INPUT = new Set([
  "ctrl+a",
  "ctrl+c",
  "ctrl+v",
  "ctrl+x",
  "ctrl+z",
]);

function comboForEvent(event: KeyboardEventLike): string {
  const parts: string[] = [];

  if (event.ctrlKey) {
    parts.push("ctrl");
  }

  if (event.metaKey) {
    parts.push("meta");
  }

  if (event.altKey) {
    parts.push("alt");
  }

  if (event.shiftKey) {
    parts.push("shift");
  }

  parts.push(eventKeyName(event.key));

  return parts.join("+");
}

/** Editing combos that must keep working inside inputs and contenteditable. */
export function isEditingCombo(event: KeyboardEventLike): boolean {
  return RESERVED_IN_INPUT.has(comboForEvent(event));
}

/**
 * True when the app claims this combo, even if the active scope or the input
 * policy suppresses its handler. Used to cancel the browser's default action
 * for claimed combos (save page, reload, print, select all).
 *
 * `bindings` should be the bindings currently registered by mounted pages and
 * dialogs, so a shortcut from an unmounted page does not hijack the browser.
 *
 * Bare keys are never claimed here: preventing them would block typing.
 * Editing combos inside inputs are left to the browser.
 */
export function shouldPreventSuppressed(
  event: KeyboardEventLike,
  bindings: Iterable<KeybindDef>,
): boolean {
  if (!event.ctrlKey && !event.metaKey && !event.altKey) {
    return false;
  }

  if (isTypingTarget(event.target) && isEditingCombo(event)) {
    return false;
  }

  for (const binding of bindings) {
    if (binding.displayOnly) {
      continue;
    }

    if (matchesEvent(event, parseKeys(binding.keys))) {
      return true;
    }
  }

  return false;
}

export function shouldFire(
  event: KeyboardEventLike,
  binding: KeybindDef,
  context: FireContext,
): boolean {
  if (binding.displayOnly) {
    return false;
  }

  if (event.isComposing || event.keyCode === 229) {
    return false;
  }

  if (event.repeat && !binding.repeat) {
    return false;
  }

  if (event.defaultPrevented) {
    return false;
  }

  if (binding.scope === "global") {
    if (binding.suspendInDialog && context.hasDialog) {
      return false;
    }
  } else if (binding.scope === "page") {
    if (context.activeScope !== "page") {
      return false;
    }
  } else if (binding.scope === "dialog") {
    if (context.activeScope !== "dialog") {
      return false;
    }
  }

  if (!matchesEvent(event, parseKeys(binding.keys))) {
    return false;
  }

  if (isTypingTarget(context.target)) {
    const hasModifier = event.ctrlKey || event.metaKey || event.altKey;

    if (!hasModifier) {
      return false;
    }

    if (!binding.allowInInput) {
      return false;
    }

    if (RESERVED_IN_INPUT.has(comboForEvent(event))) {
      return false;
    }
  }

  return true;
}
