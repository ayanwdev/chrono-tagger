import { describe, expect, test } from "bun:test";
import {
  PAGE_SCOPE,
  activeScope,
  popScope,
  pushScope,
  scopeIdsFor,
  type ScopeInstance,
} from "./scopes";

const first: ScopeInstance = { id: "dialog:first", name: "dialog" };
const second: ScopeInstance = { id: "dialog:second", name: "dialog" };

describe("scope resolution", () => {
  test("no dialog gives the page scope plus global", () => {
    const active = activeScope([]);

    expect(active).toEqual(PAGE_SCOPE);
    expect(scopeIdsFor(active)).toEqual(["page", "global"]);
  });

  test("a dialog suspends the page scope", () => {
    const stack = pushScope([], first);
    const active = activeScope(stack);

    expect(active).toEqual(first);
    expect(scopeIdsFor(active)).toEqual([first.id, "global"]);
    expect(scopeIdsFor(active)).not.toContain("page");
  });

  test("nested dialogs fire only the topmost scope", () => {
    const stack = pushScope(pushScope([], first), second);

    expect(activeScope(stack)).toEqual(second);
    expect(scopeIdsFor(activeScope(stack))).toEqual([second.id, "global"]);
  });

  test("unmounting restores the previous scope", () => {
    const stack = pushScope(pushScope([], first), second);

    expect(activeScope(popScope(stack, second.id))).toEqual(first);
    expect(activeScope(popScope(popScope(stack, second.id), first.id))).toEqual(
      PAGE_SCOPE,
    );
  });
});
