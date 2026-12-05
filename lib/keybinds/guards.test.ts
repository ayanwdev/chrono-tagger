import { describe, expect, test } from "bun:test";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = fileURLToPath(new URL("../../", import.meta.url));
const SCAN_DIRS = ["app", "components"];
const PATTERN = /addEventListener\s*\(\s*["']keydown["']|onKeyDown/;

/**
 * Field-local interactions that intentionally keep a raw handler:
 * - search inputs clear on Escape
 * - the panel search clears or closes on Escape
 * - the book authors input adds/removes rows
 * - the color picker stops row activation on keydown
 */
const ALLOWLIST = new Set([
  "components/content/content-search.tsx",
  "components/panel.tsx",
  "app/books/_components/AuthorsInput.tsx",
  "components/content/content-form/content-form-color-picker.tsx",
]);

function walk(dir: string): string[] {
  const files: string[] = [];

  for (const entry of readdirSync(dir)) {
    const full = join(dir, entry);
    const stat = statSync(full);

    if (stat.isDirectory()) {
      if (entry === "keybinds") {
        continue;
      }

      files.push(...walk(full));
    } else if (full.endsWith(".ts") || full.endsWith(".tsx")) {
      files.push(full);
    }
  }

  return files;
}

describe("raw key handlers", () => {
  test("only allowlisted files handle keydown directly", () => {
    const matches: string[] = [];

    for (const dir of SCAN_DIRS) {
      for (const file of walk(join(ROOT, dir))) {
        const rel = relative(ROOT, file).split("\\").join("/");

        if (rel.startsWith("components/keybinds/")) {
          continue;
        }

        if (PATTERN.test(readFileSync(file, "utf8"))) {
          matches.push(rel);
        }
      }
    }

    expect(matches.sort()).toEqual([...ALLOWLIST].sort());
  });
});
