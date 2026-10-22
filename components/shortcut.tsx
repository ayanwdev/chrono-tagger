"use client";

import { useEffect, useRef } from "react";

const KbdShortcut = ({ text }: { text: string }) => {
  return (
    <span className="hidden px-2 leading-none text-zinc-500 md:inline-flex md:items-center">
      {"[" + text.toUpperCase() + "]"}
    </span>
  );
};

type ShortcutMap = Record<string, () => void>;

type ShortcutOptions = {
  enabled?: boolean;
};

function isTypingTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) {
    return false;
  }

  return (
    target.isContentEditable ||
    target.tagName === "INPUT" ||
    target.tagName === "TEXTAREA" ||
    target.tagName === "SELECT"
  );
}

export function useShortcuts(
  shortcuts: ShortcutMap,
  { enabled = true }: ShortcutOptions = {},
) {
  const shortcutsRef = useRef(shortcuts);

  useEffect(() => {
    shortcutsRef.current = shortcuts;
  }, [shortcuts]);

  useEffect(() => {
    if (!enabled) {
      return;
    }

    const onKeyDown = (event: KeyboardEvent) => {
      if (
        event.defaultPrevented ||
        event.repeat ||
        event.ctrlKey ||
        event.metaKey ||
        event.altKey ||
        isTypingTarget(event.target)
      ) {
        return;
      }

      const key = event.key.length === 1 ? event.key.toLowerCase() : event.key;
      const action =
        shortcutsRef.current[key] ?? shortcutsRef.current[event.key];

      if (!action) {
        return;
      }

      event.preventDefault();
      action();
    };

    window.addEventListener("keydown", onKeyDown);

    return () => {
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [enabled]);
}

export default KbdShortcut;
