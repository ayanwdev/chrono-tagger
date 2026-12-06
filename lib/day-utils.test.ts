import { describe, expect, test } from "bun:test";
import {
  diffDayContributions,
  dayContribution,
  weekdayOfKey,
} from "@/lib/day-utils";
import { addDaysToKey } from "@/lib/goal-utils";

describe("weekdayOfKey", () => {
  test("maps keys to weekdays with calendar math", () => {
    expect(weekdayOfKey("2026-03-08")).toBe("sun");
    expect(weekdayOfKey("2026-03-09")).toBe("mon");
    expect(weekdayOfKey("2026-03-14")).toBe("sat");
    expect(weekdayOfKey("2026-01-01")).toBe("thu");
  });
});

describe("dayContribution", () => {
  test("counts only counted sessions", () => {
    expect(
      dayContribution({ day: "2026-03-10", counted: true, durationSec: 120 }),
    ).toEqual({ day: "2026-03-10", sec: 120, count: 1 });

    expect(
      dayContribution({ day: "2026-03-10", counted: false, durationSec: 59 }),
    ).toEqual({ day: "2026-03-10", sec: 0, count: 0 });
  });
});

describe("diffDayContributions", () => {
  test("moves a session across midnight", () => {
    const deltas = diffDayContributions(
      { day: "2026-03-10", sec: 120, count: 1 },
      { day: "2026-03-11", sec: 120, count: 1 },
    );

    expect(deltas.get("2026-03-10")).toEqual({ sec: -120, count: -1 });
    expect(deltas.get("2026-03-11")).toEqual({ sec: 120, count: 1 });
    expect(deltas.size).toBe(2);
  });

  test("handles a flip across the 60-second threshold", () => {
    const deltas = diffDayContributions(
      { day: "2026-03-10", sec: 0, count: 0 },
      { day: "2026-03-10", sec: 60, count: 1 },
    );

    // An uncounted session contributes nothing, so the flip to counted adds
    // the full duration and one session.
    expect(deltas.get("2026-03-10")).toEqual({ sec: 60, count: 1 });

    const back = diffDayContributions(
      { day: "2026-03-10", sec: 60, count: 1 },
      { day: "2026-03-10", sec: 0, count: 0 },
    );

    expect(back.get("2026-03-10")).toEqual({ sec: -60, count: -1 });
  });

  test("drops an unchanged day", () => {
    const deltas = diffDayContributions(
      { day: "2026-03-10", sec: 120, count: 1 },
      { day: "2026-03-10", sec: 120, count: 1 },
    );

    expect(deltas.size).toBe(0);
  });

  test("delete and restore are inverses", () => {
    const contribution = dayContribution({
      day: "2026-03-10",
      counted: true,
      durationSec: 90,
    });

    expect(
      diffDayContributions(contribution, undefined).get("2026-03-10"),
    ).toEqual({ sec: -90, count: -1 });
    expect(
      diffDayContributions(undefined, contribution).get("2026-03-10"),
    ).toEqual({ sec: 90, count: 1 });
  });
});

describe("addDaysToKey", () => {
  test("crosses month and year ends", () => {
    expect(addDaysToKey("2026-01-31", 1)).toBe("2026-02-01");
    expect(addDaysToKey("2026-12-31", 1)).toBe("2027-01-01");
    expect(addDaysToKey("2026-01-01", -1)).toBe("2025-12-31");
    expect(addDaysToKey("2028-02-28", 1)).toBe("2028-02-29");
    expect(addDaysToKey("2026-02-28", 1)).toBe("2026-03-01");
  });
});
