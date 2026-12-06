import { weekdayOfKey } from "@/lib/day-utils";
import { addDaysToKey, type WeekStart } from "@/lib/goal-utils";

/** Settings used when `users/{uid}/state/streak` does not exist yet. */
export const STREAK_DEFAULTS = {
  targetDays: 30,
  minSec: 3600,
  restWeekdays: [] as WeekStart[],
  best: 0,
};

export const STREAK_LIMITS = {
  targetDays: [1, 365],
  minSec: [60, 86400],
  maxRestDays: 6,
  lookbackDays: 400,
} as const;

export type DayRecord = {
  totalSec: number;
  /** `minSec` in force when the day was last written. */
  requiredSec?: number;
};

/**
 * A day is met at its own `requiredSec` snapshot, so raising the minimum
 * later never rewrites a finished day. A day with no doc is missed.
 */
export function isDayMet(day: DayRecord | undefined, minSec: number): boolean {
  if (!day) return false;

  return day.totalSec >= (day.requiredSec ?? minSec);
}

/**
 * Derive the streak. `run` walks back from yesterday, skipping missed rest
 * days, and stops at the first missed non-rest day. Today's partial progress
 * never breaks a streak: it only ever adds one.
 */
export function computeStreak({
  days,
  settings,
  todayKey,
  lookbackDays = STREAK_LIMITS.lookbackDays,
}: {
  days: Map<string, DayRecord>;
  settings: { minSec: number; restWeekdays: WeekStart[] };
  todayKey: string;
  lookbackDays?: number;
}): {
  streak: number;
  run: number;
  todayMet: boolean;
  todaySec: number;
  capped: boolean;
  endedOn: string | null;
} {
  const today = days.get(todayKey);
  const todayMet = isDayMet(today, settings.minSec);
  const todaySec = today?.totalSec ?? 0;
  const restDays = new Set(settings.restWeekdays);
  let run = 0;
  let capped = true;
  let endedOn: string | null = todayMet ? todayKey : null;

  for (let offset = 1; offset <= lookbackDays; offset += 1) {
    const key = addDaysToKey(todayKey, -offset);

    if (isDayMet(days.get(key), settings.minSec)) {
      run += 1;

      if (endedOn === null) {
        endedOn = key;
      }

      continue;
    }

    if (restDays.has(weekdayOfKey(key))) {
      continue;
    }

    capped = false;
    break;
  }

  const streak = run + (todayMet ? 1 : 0);

  return {
    streak,
    run,
    todayMet,
    todaySec,
    capped,
    endedOn: streak === 0 ? null : endedOn,
  };
}
