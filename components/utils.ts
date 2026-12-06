import { BookError } from "@/lib/managers/book";
import { CategoryError } from "@/lib/managers/category";
import { GoalError } from "@/lib/managers/goal";
import { ProjectError } from "@/lib/managers/project";
import { TagError } from "@/lib/managers/tag";
import { StreakError } from "@/lib/managers/streak";

export const HEX_COLOR_RE = /^#[0-9A-Fa-f]{6}$/;

export const COLOR_PRESETS = [
  "#EF4444",
  "#F97316",
  "#EAB308",
  "#22C55E",
  "#14B8A6",
  "#3B82F6",
  "#8B5CF6",
  "#EC4899",
  "#94A3B8",
] as const;

export function isHexColor(value: string): boolean {
  return HEX_COLOR_RE.test(value.trim());
}

export function parseMajorUnits(value: string): number | null {
  const trimmed = value.trim();

  if (!/^\d+(\.\d{0,2})?$/.test(trimmed)) {
    return null;
  }

  const [whole, fraction = ""] = trimmed.split(".");
  const minor = Number(whole) * 100 + Number(fraction.padEnd(2, "0"));

  return Number.isSafeInteger(minor) ? minor : null;
}

export function formatMajorUnits(minor: number): string {
  return (minor / 100).toFixed(2);
}

export function formatRate(minor?: number): string {
  return typeof minor === "number" ? `${formatMajorUnits(minor)}/H` : "";
}

export function errorMessage(err: unknown, fallback: string): string {
  if (
    err instanceof TagError ||
    err instanceof CategoryError ||
    err instanceof BookError ||
    err instanceof GoalError ||
    err instanceof ProjectError ||
    err instanceof StreakError
  ) {
    return err.message;
  }

  return fallback;
}

export function isTypingTarget(target: EventTarget | null): boolean {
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
