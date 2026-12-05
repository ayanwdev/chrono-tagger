import {
  addDaysToKey,
  startOfZonedDayKey,
  zonedDayKey,
} from "@/lib/goal-utils";

export type StatsRange =
  "LAST_7D" | "LAST_30D" | "THIS_MONTH" | "THIS_YEAR" | "ALL";

export type StatsWindow = {
  from: Date;
  to?: Date;
};

export const STATS_RANGES: StatsRange[] = [
  "LAST_7D",
  "LAST_30D",
  "THIS_MONTH",
  "THIS_YEAR",
  "ALL",
];

/**
 * Local range window for the log. `to` is exclusive and omitted for `ALL`;
 * `from` uses the user's timezone so local days/weeks/months line up.
 */
export function rangeToWindow(
  range: StatsRange,
  now: Date,
  timezone: string,
): StatsWindow {
  if (range === "ALL") {
    return { from: new Date(0) };
  }

  const todayKey = zonedDayKey(now, timezone);

  if (range === "LAST_7D") {
    return {
      from: startOfZonedDayKey(addDaysToKey(todayKey, -6), timezone),
      to: startOfZonedDayKey(addDaysToKey(todayKey, 1), timezone),
    };
  }

  if (range === "LAST_30D") {
    return {
      from: startOfZonedDayKey(addDaysToKey(todayKey, -29), timezone),
      to: startOfZonedDayKey(addDaysToKey(todayKey, 1), timezone),
    };
  }

  if (range === "THIS_MONTH") {
    return {
      from: startOfZonedDayKey(`${todayKey.slice(0, 7)}-01`, timezone),
      to: startOfZonedDayKey(addDaysToKey(todayKey, 1), timezone),
    };
  }

  return {
    from: startOfZonedDayKey(`${todayKey.slice(0, 4)}-01-01`, timezone),
    to: startOfZonedDayKey(addDaysToKey(todayKey, 1), timezone),
  };
}
