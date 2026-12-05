import { describe, expect, test } from "bun:test";
import { formatKeys } from "./format";
import { parseKeys } from "./parse";

describe("parseKeys", () => {
  test("parses modifiers and a letter", () => {
    expect(parseKeys("ctrl+shift+s")).toEqual({
      ctrl: true,
      meta: false,
      alt: false,
      shift: true,
      key: "s",
    });
  });

  test("normalizes space aliases", () => {
    expect(parseKeys("ctrl+space")).toEqual({
      ctrl: true,
      meta: false,
      alt: false,
      shift: false,
      key: " ",
    });
    expect(parseKeys("ctrl+spc")).toEqual(parseKeys("ctrl+space"));
  });

  test("normalizes escape and enter aliases", () => {
    expect(parseKeys("esc")).toEqual(parseKeys("escape"));
    expect(parseKeys("return")).toEqual(parseKeys("enter"));
  });

  test("treats ? and shift+/ as the same binding", () => {
    expect(parseKeys("?")).toEqual({
      ctrl: false,
      meta: false,
      alt: false,
      shift: true,
      key: "/",
    });
    expect(parseKeys("shift+/")).toEqual(parseKeys("?"));
  });

  test("parses digits and arrows", () => {
    expect(parseKeys("1").key).toBe("1");
    expect(parseKeys("arrowup").key).toBe("arrowup");
    expect(parseKeys("up").key).toBe("arrowup");
  });
});

describe("formatKeys", () => {
  test("formats modifier and key names", () => {
    expect(formatKeys("ctrl+space")).toBe("CTRL+SPC");
    expect(formatKeys("ctrl+spc")).toBe("CTRL+SPC");
    expect(formatKeys("ctrl+enter")).toBe("CTRL+ENTER");
    expect(formatKeys("escape")).toBe("ESC");
    expect(formatKeys("esc")).toBe("ESC");
    expect(formatKeys("arrowup")).toBe("ARROWUP");
  });

  test("keeps printable symbols and digits", () => {
    expect(formatKeys("/")).toBe("/");
    expect(formatKeys("?")).toBe("?");
    expect(formatKeys("1")).toBe("1");
    expect(formatKeys("shift+/")).toBe("SHIFT+/");
  });
});
