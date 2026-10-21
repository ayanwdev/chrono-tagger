export const HEX_COLOR_RE = /^#[0-9A-Fa-f]{6}$/;

export function normalizeColor(value: unknown): string | null {
  const trimmed = typeof value === "string" ? value.trim() : "";

  return HEX_COLOR_RE.test(trimmed) ? trimmed.toUpperCase() : null;
}
