import type { WeekStart } from "@/lib/goal-utils";

// Pure calendar helpers. No Firestore, no React and no timezone: a day key is
// already a local calendar date, so weekday arithmetic is plain UTC math.

export type DayContribution = {
  day: string;
  sec: number;
  count: number;
};

export type DayDelta = {
  sec: number;
  count: number;
};

/** Sunday-first, the same order as `Date.getUTCDay()`. */
const WEEKDAYS: WeekStart[] = ["sun", "mon", "tue", "wed", "thu", "fri", "sat"];

function keyToUtcMs(key: string): number {
  const [year, month, day] = key.split("-").map(Number);

  return Date.UTC(year, month - 1, day);
}

/** Weekday for a `YYYY-MM-DD` key, e.g. `2026-03-08` is `"sun"`. */
export function weekdayOfKey(key: string): WeekStart {
  return WEEKDAYS[new Date(keyToUtcMs(key)).getUTCDay()];
}

/** What a session adds to a day total. Uncounted sessions add nothing. */
export function dayContribution(session: {
  day: string;
  counted: boolean;
  durationSec: number;
}): DayContribution {
  return {
    day: session.day,
    sec: session.counted ? session.durationSec : 0,
    count: session.counted ? 1 : 0,
  };
}

/**
 * Per-day deltas between two contributions, dropping zero deltas. One
 * contribution is always a single session, so this covers a move across
 * midnight, a flip across the 60-second threshold, and an unchanged day.
 */
export function diffDayContributions(
  before?: DayContribution,
  after?: DayContribution,
): Map<string, DayDelta> {
  const deltas = new Map<string, DayDelta>();
  const keys = new Set<string>();

  if (before) keys.add(before.day);
  if (after) keys.add(after.day);

  for (const key of keys) {
    const sec =
      (after?.day === key ? after.sec : 0) -
      (before?.day === key ? before.sec : 0);
    const count =
      (after?.day === key ? after.count : 0) -
      (before?.day === key ? before.count : 0);

    if (sec !== 0 || count !== 0) {
      deltas.set(key, { sec, count });
    }
  }

  return deltas;
}
