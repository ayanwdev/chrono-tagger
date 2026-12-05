import { describe, expect, test } from "bun:test";
import { findConflicts } from "./conflicts";
import { KEYBINDS, type KeybindDef } from "./registry";

describe("findConflicts", () => {
  test("the real registry has no conflicts", () => {
    expect(findConflicts()).toEqual([]);
  });

  test("detects two bindings on the same keys in the same scope and context", () => {
    const registry = {
      "a.one": {
        keys: "ctrl+k",
        scope: "page",
        description: "One",
        context: "a",
      },
      "a.two": {
        keys: "ctrl+k",
        scope: "page",
        description: "Two",
        context: "a",
      },
    } satisfies Record<string, KeybindDef>;

    const conflicts = findConflicts(registry);

    expect(conflicts).toHaveLength(1);
    expect(conflicts[0]?.ids).toEqual(["a.one", "a.two"]);
  });

  test("allows the same keys on different pages", () => {
    const registry = {
      "a.one": { keys: "1", scope: "page", description: "One", context: "a" },
      "b.two": { keys: "1", scope: "page", description: "Two", context: "b" },
    } satisfies Record<string, KeybindDef>;

    expect(findConflicts(registry)).toEqual([]);
  });

  test("detects a global binding that shares keys with another scope", () => {
    const registry = {
      "global.one": { keys: "d", scope: "global", description: "One" },
      "page.two": {
        keys: "d",
        scope: "page",
        description: "Two",
        context: "x",
      },
    } satisfies Record<string, KeybindDef>;

    expect(findConflicts(registry)).toHaveLength(1);
  });

  test("normalizes aliases before comparing", () => {
    const registry = {
      "a.one": {
        keys: "ctrl+space",
        scope: "page",
        description: "One",
        context: "a",
      },
      "a.two": {
        keys: "ctrl+spc",
        scope: "page",
        description: "Two",
        context: "a",
      },
    } satisfies Record<string, KeybindDef>;

    expect(findConflicts(registry)).toHaveLength(1);
  });

  test("registry keys are the documented ids", () => {
    expect(Object.keys(KEYBINDS)).toContain("timer.toggle");
    expect(Object.keys(KEYBINDS)).toContain("dialog.save");
  });
});
