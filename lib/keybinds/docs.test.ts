import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { KEYBINDS } from "./registry";

const DOC_PATH = new URL("../../docs/keybinds.md", import.meta.url);

const ID_PATTERN =
  /`((?:global|timer|panel|content|stats|tags|projects|dialog|authors)\.[a-z-]+)`/g;

function documentedIds(): Set<string> {
  const text = readFileSync(DOC_PATH, "utf8");
  const ids = new Set<string>();

  for (const match of text.matchAll(ID_PATTERN)) {
    if (match[1]) {
      ids.add(match[1]);
    }
  }

  return ids;
}

describe("docs/keybinds.md", () => {
  test("documents exactly the registry ids", () => {
    const documented = [...documentedIds()].sort();
    const registered = Object.keys(KEYBINDS).sort();

    expect(documented).toEqual(registered);
  });
});
