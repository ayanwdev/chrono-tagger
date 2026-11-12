import { formatClock } from "@/lib/format";

export const APP_TITLE = "ChronoTagger";
export const PLAY = "\u25B6\uFE0F";
export const PAUSE = "\u23F8\uFE0F";

export type TimerTitleStatus = "loading" | "idle" | "running" | "paused";

export function getTimerTitle(
  status: TimerTitleStatus,
  elapsedSec: number,
): string {
  if (status === "running") {
    return `${PLAY} ${formatClock(elapsedSec)}`;
  }

  if (status === "paused") {
    return `${PAUSE} ${formatClock(elapsedSec)}`;
  }

  return APP_TITLE;
}
