const MODIFIER_DISPLAY: Record<string, string> = {
  ctrl: "CTRL",
  control: "CTRL",
  meta: "META",
  cmd: "META",
  command: "META",
  super: "META",
  alt: "ALT",
  option: "ALT",
  shift: "SHIFT",
};

const KEY_DISPLAY: Record<string, string> = {
  space: "SPC",
  spc: "SPC",
  " ": "SPC",
  escape: "ESC",
  esc: "ESC",
  enter: "ENTER",
  return: "ENTER",
  backspace: "BACKSPACE",
  delete: "DELETE",
  del: "DELETE",
  arrowup: "ARROWUP",
  arrowdown: "ARROWDOWN",
  arrowleft: "ARROWLEFT",
  arrowright: "ARROWRIGHT",
  up: "ARROWUP",
  down: "ARROWDOWN",
  left: "ARROWLEFT",
  right: "ARROWRIGHT",
  pageup: "PAGEUP",
  pagedown: "PAGEDOWN",
  home: "HOME",
  end: "END",
  tab: "TAB",
};

export function formatKeys(input: string): string {
  return input
    .split("+")
    .filter((part) => part.length > 0)
    .map((part) => {
      const lower = part.toLowerCase();
      return (
        MODIFIER_DISPLAY[lower] ?? KEY_DISPLAY[lower] ?? part.toUpperCase()
      );
    })
    .join("+");
}
