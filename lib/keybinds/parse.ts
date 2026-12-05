export type ParsedKeys = {
  ctrl: boolean;
  meta: boolean;
  alt: boolean;
  shift: boolean;
  key: string;
};

type Modifier = "ctrl" | "meta" | "alt" | "shift";

const MODIFIER_ALIASES: Record<string, Modifier> = {
  ctrl: "ctrl",
  control: "ctrl",
  meta: "meta",
  cmd: "meta",
  command: "meta",
  super: "meta",
  alt: "alt",
  option: "alt",
  shift: "shift",
};

const KEY_ALIASES: Record<string, string> = {
  space: " ",
  spc: " ",
  esc: "escape",
  escape: "escape",
  return: "enter",
  enter: "enter",
  backspace: "backspace",
  del: "delete",
  delete: "delete",
  up: "arrowup",
  down: "arrowdown",
  left: "arrowleft",
  right: "arrowright",
  arrowup: "arrowup",
  arrowdown: "arrowdown",
  arrowleft: "arrowleft",
  arrowright: "arrowright",
  pageup: "pageup",
  pagedown: "pagedown",
  home: "home",
  end: "end",
  tab: "tab",
};

/**
 * Printable symbols that require Shift on a US keyboard, mapped to the
 * unshifted key. They let `?` and `shift+/` describe the same binding.
 */
export const SHIFTED_SYMBOLS: Record<string, string> = {
  "?": "/",
  "!": "1",
  "@": "2",
  "#": "3",
  $: "4",
  "%": "5",
  "^": "6",
  "&": "7",
  "*": "8",
  "(": "9",
  ")": "0",
  _: "-",
  "+": "=",
  "{": "[",
  "}": "]",
  "|": "\\",
  ":": ";",
  '"': "'",
  "<": ",",
  ">": ".",
  "~": "`",
};

export function normalizeKeyName(raw: string): string {
  const lower = raw.toLowerCase();
  return KEY_ALIASES[lower] ?? lower;
}

export function parseKeys(input: string): ParsedKeys {
  const parsed: ParsedKeys = {
    ctrl: false,
    meta: false,
    alt: false,
    shift: false,
    key: "",
  };

  const parts = input.split("+").filter((part) => part.length > 0);

  for (const part of parts) {
    const modifier = MODIFIER_ALIASES[part.toLowerCase()];

    if (modifier) {
      parsed[modifier] = true;
      continue;
    }

    let key = normalizeKeyName(part);
    const shiftedBase = SHIFTED_SYMBOLS[key];

    if (shiftedBase) {
      key = shiftedBase;
      parsed.shift = true;
    }

    parsed.key = key;
  }

  return parsed;
}
