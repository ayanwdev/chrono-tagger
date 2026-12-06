import { describe, expect, test } from "bun:test";
import { addDaysToKey } from "@/lib/goal-utils";
import {
  STREAK_DEFAULTS,
  STREAK_LIMITS,
  computeStreak,
  isDayMet,
  type DayRecord,
} from "@/lib/streak-utils";

const TODAY = "2026-03-11";
const MIN = 3_600;

function days(
  entries: Record<string, number | DayRecord>,
): Map<string, DayRecord> {
  const map = new Map<string, DayRecord>();

  for (const [key, value] of Object.entries(entries)) {
    map.set(key, typeof value === "number" ? { totalSec: value } : value);
  }

  return map;
}

function streak(
  entries: Record<string, number | DayRecord>,
  rest: string[] = [],
) {
  return computeStreak({
    days: days(entries),
    settings: {
      minSec: MIN,
      restWeekdays: rest as never,
    },
    todayKey: TODAY,
  });
}

describe("constants", () => {
  test("defaults and limits match the model", () => {
    expect(STREAK_DEFAULTS).toEqual({
      targetDays: 30,
      minSec: 3600,
      restWeekdays: [],
      best: 0,
    });
    expect(STREAK_LIMITS.lookbackDays).toBe(400);
    expect(STREAK_LIMITS.maxRestDays).toBe(6);
    expect(STREAK_LIMITS.targetDays).toEqual([1, 365]);
    expect(STREAK_LIMITS.minSec).toEqual([60, 86400]);
  });
});

describe("isDayMet", () => {
  test("uses the snapshot when present", () => {
    expect(isDayMet({ totalSec: 3600, requiredSec: 3600 }, 10_800)).toBe(true);
    expect(isDayMet({ totalSec: 3600 }, 10_800)).toBe(false);
    expect(isDayMet(undefined, 60)).toBe(false);
  });
});

describe("computeStreak", () => {
  test("no days is an empty streak", () => {
    expect(streak({})).toEqual({
      streak: 0,
      run: 0,
      todayMet: false,
      todaySec: 0,
      capped: false,
      endedOn: null,
    });
  });

  test("yesterday and the day before met, today unmet", () => {
    const result = streak({
      "2026-03-10": MIN,
      "2026-03-09": MIN,
      "2026-03-08": 100,
    });

    expect(result.run).toBe(2);
    expect(result.streak).toBe(2);
    expect(result.todayMet).toBe(false);
    expect(result.endedOn).toBe("2026-03-10");
    expect(result.capped).toBe(false);
  });

  test("today met adds one and ends the streak today", () => {
    const result = streak({
      "2026-03-11": MIN,
      "2026-03-10": MIN,
      "2026-03-09": MIN,
    });

    expect(result.streak).toBe(3);
    expect(result.todayMet).toBe(true);
    expect(result.todaySec).toBe(MIN);
    expect(result.endedOn).toBe("2026-03-11");
  });

  test("a gap breaks the run", () => {
    const result = streak({
      "2026-03-11": MIN,
      "2026-03-10": 0,
      "2026-03-09": MIN,
    });

    expect(result.streak).toBe(1);
    expect(result.run).toBe(0);
    expect(result.endedOn).toBe("2026-03-11");
  });

  test("a missed rest day is skipped", () => {
    // 2026-03-08 is a Sunday and 2026-03-10 a Tuesday.
    const result = computeStreak({
      days: days({
        "2026-03-10": MIN,
        "2026-03-09": MIN,
        "2026-03-07": MIN,
      }),
      settings: { minSec: MIN, restWeekdays: ["sun"] },
      todayKey: TODAY,
    });

    // Tue and Mon are met, Sun is a skipped rest day, Sat is met.
    expect(result.run).toBe(3);
    expect(result.streak).toBe(3);
    expect(result.capped).toBe(false);
    expect(result.endedOn).toBe("2026-03-10");
  });

  test("a met rest day counts", () => {
    const result = computeStreak({
      days: days({
        "2026-03-10": MIN,
        "2026-03-09": MIN,
        "2026-03-08": MIN,
      }),
      settings: { minSec: MIN, restWeekdays: ["sun"] },
      todayKey: TODAY,
    });

    expect(result.run).toBe(3);
  });

  test("a requiredSec snapshot is not rewritten by a higher minimum", () => {
    const result = streak({
      "2026-03-10": { totalSec: 3_600, requiredSec: 3_600 },
    });

    expect(result.run).toBe(1);
  });

  test("a day without requiredSec uses the current minimum", () => {
    const result = streak({
      "2026-03-10": { totalSec: 3_600 },
      "2026-03-09": { totalSec: 3_600 },
    });

    expect(MIN).toBe(3_600);
    expect(result.run).toBe(2);

    expect(
      computeStreak({
        days: days({ "2026-03-10": 3_600 }),
        settings: { minSec: 10_800, restWeekdays: [] },
        todayKey: TODAY,
      }).run,
    ).toBe(0);
  });

  test("400 consecutive met days is capped", () => {
    const entries: Record<string, number> = {};

    for (let offset = 1; offset <= STREAK_LIMITS.lookbackDays; offset += 1) {
      entries[addDaysToKey(TODAY, -offset)] = MIN;
    }

    const result = streak(entries);

    expect(result.run).toBe(STREAK_LIMITS.lookbackDays);
    expect(result.streak).toBe(STREAK_LIMITS.lookbackDays);
    expect(result.capped).toBe(true);
    expect(result.endedOn).toBe("2026-03-10");
  });

  test("endedOn for a today-met and a today-unmet streak", () => {
    expect(
      streak({
        "2026-03-11": MIN,
        "2026-03-10": MIN,
        "2026-03-09": MIN,
      }).endedOn,
    ).toBe("2026-03-11");

    expect(
      streak({
        "2026-03-10": MIN,
        "2026-03-09": MIN,
      }).endedOn,
    ).toBe("2026-03-10");
  });
});
