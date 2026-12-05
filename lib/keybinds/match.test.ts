import { describe, expect, test } from "bun:test";
import {
  isEditingCombo,
  matchesEvent,
  shouldFire,
  shouldPreventSuppressed,
  type KeyboardEventLike,
} from "./match";
import { parseKeys } from "./parse";
import type { KeybindDef } from "./registry";

function event(overrides: Partial<KeyboardEventLike> = {}): KeyboardEventLike {
  return {
    key: "a",
    ctrlKey: false,
    metaKey: false,
    altKey: false,
    shiftKey: false,
    repeat: false,
    defaultPrevented: false,
    isComposing: false,
    keyCode: 0,
    target: null,
    ...overrides,
  };
}

const input = { tagName: "INPUT" } as unknown as EventTarget;
const textarea = { tagName: "TEXTAREA" } as unknown as EventTarget;

const pageBinding: KeybindDef = {
  keys: "n",
  scope: "page",
  description: "New",
};

const dialogSave: KeybindDef = {
  keys: "ctrl+enter",
  scope: "dialog",
  description: "Save",
  allowInInput: true,
};

describe("matchesEvent", () => {
  test("requires exact modifiers", () => {
    expect(
      matchesEvent(event({ key: "s", ctrlKey: true }), parseKeys("ctrl+s")),
    ).toBe(true);
    expect(
      matchesEvent(
        event({ key: "s", ctrlKey: true, shiftKey: true }),
        parseKeys("ctrl+s"),
      ),
    ).toBe(false);
  });

  test("matches shifted symbols either way", () => {
    expect(
      matchesEvent(event({ key: "?", shiftKey: true }), parseKeys("shift+/")),
    ).toBe(true);
    expect(
      matchesEvent(event({ key: "?", shiftKey: true }), parseKeys("?")),
    ).toBe(true);
  });

  test("matches printable keys independent of case", () => {
    expect(matchesEvent(event({ key: "N" }), parseKeys("n"))).toBe(true);
  });
});

describe("shouldFire", () => {
  test("ignores bare keys in an input", () => {
    expect(
      shouldFire(event({ key: "n", target: input }), pageBinding, {
        activeScope: "page",
        hasDialog: false,
        target: input,
      }),
    ).toBe(false);
  });

  test("allows ctrl+enter in an input when allowInInput is set", () => {
    expect(
      shouldFire(
        event({ key: "Enter", ctrlKey: true, target: textarea }),
        dialogSave,
        { activeScope: "dialog", hasDialog: true, target: textarea },
      ),
    ).toBe(true);
  });

  test("never hijacks ctrl+a inside an input", () => {
    const binding: KeybindDef = {
      keys: "ctrl+a",
      scope: "page",
      description: "Add",
      allowInInput: true,
    };

    expect(
      shouldFire(event({ key: "a", ctrlKey: true, target: input }), binding, {
        activeScope: "page",
        hasDialog: false,
        target: input,
      }),
    ).toBe(false);
  });

  test("ignores IME composition and keyCode 229", () => {
    expect(
      shouldFire(event({ key: "n", isComposing: true }), pageBinding, {
        activeScope: "page",
        hasDialog: false,
        target: null,
      }),
    ).toBe(false);
    expect(
      shouldFire(event({ key: "n", keyCode: 229 }), pageBinding, {
        activeScope: "page",
        hasDialog: false,
        target: null,
      }),
    ).toBe(false);
  });

  test("ignores repeats unless the binding opts in", () => {
    expect(
      shouldFire(event({ key: "n", repeat: true }), pageBinding, {
        activeScope: "page",
        hasDialog: false,
        target: null,
      }),
    ).toBe(false);
    expect(
      shouldFire(
        event({ key: "n", repeat: true }),
        { ...pageBinding, repeat: true },
        { activeScope: "page", hasDialog: false, target: null },
      ),
    ).toBe(true);
  });

  test("ignores handled events", () => {
    expect(
      shouldFire(event({ key: "n", defaultPrevented: true }), pageBinding, {
        activeScope: "page",
        hasDialog: false,
        target: null,
      }),
    ).toBe(false);
  });

  test("never fires display-only bindings", () => {
    expect(
      shouldFire(
        event({ key: "Escape" }),
        {
          keys: "escape",
          scope: "dialog",
          description: "Close",
          displayOnly: true,
        },
        { activeScope: "dialog", hasDialog: true, target: null },
      ),
    ).toBe(false);
  });

  test("respects page and dialog scopes", () => {
    expect(
      shouldFire(event({ key: "n" }), pageBinding, {
        activeScope: "dialog",
        hasDialog: true,
        target: null,
      }),
    ).toBe(false);
    expect(
      shouldFire(event({ key: "Enter", ctrlKey: true }), dialogSave, {
        activeScope: "page",
        hasDialog: false,
        target: null,
      }),
    ).toBe(false);
  });

  test("suspends a global binding in a dialog when configured", () => {
    const binding: KeybindDef = {
      keys: "d",
      scope: "global",
      description: "Theme",
      suspendInDialog: true,
    };

    expect(
      shouldFire(event({ key: "d" }), binding, {
        activeScope: "dialog",
        hasDialog: true,
        target: null,
      }),
    ).toBe(false);
    expect(
      shouldFire(event({ key: "d" }), binding, {
        activeScope: "page",
        hasDialog: false,
        target: null,
      }),
    ).toBe(true);
  });
});

describe("shouldPreventSuppressed", () => {
  const registry = {
    "timer.reset": {
      keys: "ctrl+r",
      scope: "page",
      description: "Reset",
    },
    "timer.add": {
      keys: "ctrl+a",
      scope: "page",
      description: "Add",
    },
    "dialog.close": {
      keys: "escape",
      scope: "dialog",
      description: "Close",
      displayOnly: true,
    },
  } satisfies Record<string, KeybindDef>;

  test("cancels a claimed combo even when its handler is suppressed", () => {
    expect(
      shouldPreventSuppressed(
        event({ key: "r", ctrlKey: true }),
        Object.values(registry),
      ),
    ).toBe(true);
  });

  test("compares keys case-insensitively for CapsLock", () => {
    expect(
      shouldPreventSuppressed(
        event({ key: "R", ctrlKey: true }),
        Object.values(registry),
      ),
    ).toBe(true);
  });

  test("keeps editing combos working inside inputs", () => {
    for (const key of ["a", "c", "v", "x", "z"]) {
      expect(
        shouldPreventSuppressed(
          event({ key, ctrlKey: true, target: input }),
          Object.values(registry),
        ),
      ).toBe(false);
    }

    expect(isEditingCombo(event({ key: "a", ctrlKey: true }))).toBe(true);
  });

  test("cancels a claimed select-all outside inputs", () => {
    expect(
      shouldPreventSuppressed(
        event({ key: "a", ctrlKey: true }),
        Object.values(registry),
      ),
    ).toBe(true);
  });

  test("never cancels bare keys or unclaimed combos", () => {
    expect(
      shouldPreventSuppressed(event({ key: "n" }), Object.values(registry)),
    ).toBe(false);
    expect(
      shouldPreventSuppressed(
        event({ key: "s", ctrlKey: true }),
        Object.values(registry),
      ),
    ).toBe(false);
    expect(
      shouldPreventSuppressed(
        event({ key: "Escape" }),
        Object.values(registry),
      ),
    ).toBe(false);
  });

  test("does not cancel display-only hints", () => {
    const hintsOnly = {
      "hint.thing": {
        keys: "ctrl+r",
        scope: "dialog",
        description: "Hint",
        displayOnly: true,
      },
    } satisfies Record<string, KeybindDef>;

    expect(
      shouldPreventSuppressed(
        event({ key: "r", ctrlKey: true }),
        Object.values(hintsOnly),
      ),
    ).toBe(false);
  });
});
