import { describe, expect, test } from "bun:test";
import {
  addDaysToKey,
  autoGoalLabel,
  computeStreak,
  dailyTotals,
  goalProgress,
  periodRange,
  sessionMatchesGoal,
  startOfZonedDay,
  zonedDayKey,
} from "@/lib/goal-utils";

const TAG_A = "TAG_A";
const TAG_B = "TAG_B";
const CAT_A = "CAT_A";
const CAT_B = "CAT_B";
const BOOK_A = "BOOK_A";
const BOOK_B = "BOOK_B";

function iso(date: Date): string {
  return date.toISOString();
}

function session(
  startedAt: string,
  durationSec: number,
  overrides: Partial<{
    counted: boolean;
    tagIds: string[];
    categoryIds: string[];
    bookIds: string[];
  }> = {},
) {
  return {
    startedAt: new Date(startedAt),
    durationSec,
    counted: true,
    tagIds: [],
    categoryIds: [],
    bookIds: [],
    ...overrides,
  };
}

describe("zoned day helpers", () => {
  test("formats a day key in the user's timezone", () => {
    expect(zonedDayKey(new Date("2026-03-10T20:00:00Z"), "Asia/Dhaka")).toBe(
      "2026-03-11",
    );
  });

  test("finds local midnight", () => {
    expect(
      iso(startOfZonedDay(new Date("2026-03-10T20:00:00Z"), "Asia/Dhaka")),
    ).toBe("2026-03-10T18:00:00.000Z");
  });

  test("adds days across month and year boundaries", () => {
    expect(addDaysToKey("2026-02-28", 1)).toBe("2026-03-01");
    expect(addDaysToKey("2028-02-28", 1)).toBe("2028-02-29");
    expect(addDaysToKey("2026-01-01", -1)).toBe("2025-12-31");
  });
});

describe("periodRange", () => {
  test("uses the local day for primary and daily", () => {
    const now = new Date("2026-03-10T20:00:00Z");
    const daily = periodRange("daily", now, "Asia/Dhaka", "mon");
    const primary = periodRange("primary", now, "Asia/Dhaka", "mon");

    expect(iso(daily.start)).toBe("2026-03-10T18:00:00.000Z");
    expect(iso(daily.end)).toBe("2026-03-11T18:00:00.000Z");
    expect(primary).toEqual(daily);
  });

  test("uses the selected week start", () => {
    const now = new Date("2026-03-10T20:00:00Z");
    const monday = periodRange("weekly", now, "Asia/Dhaka", "mon");
    const sunday = periodRange("weekly", now, "Asia/Dhaka", "sun");

    expect(iso(monday.start)).toBe("2026-03-08T18:00:00.000Z");
    expect(iso(monday.end)).toBe("2026-03-15T18:00:00.000Z");
    expect(iso(sunday.start)).toBe("2026-03-07T18:00:00.000Z");
    expect(iso(sunday.end)).toBe("2026-03-14T18:00:00.000Z");
  });

  test("uses the local calendar month", () => {
    const range = periodRange(
      "monthly",
      new Date("2026-02-15T12:00:00Z"),
      "Asia/Dhaka",
      "mon",
    );

    expect(iso(range.start)).toBe("2026-01-31T18:00:00.000Z");
    expect(iso(range.end)).toBe("2026-02-28T18:00:00.000Z");
  });

  test("handles the spring DST transition in New York", () => {
    const range = periodRange(
      "daily",
      new Date("2026-03-08T16:00:00Z"),
      "America/New_York",
      "mon",
    );

    expect(iso(range.start)).toBe("2026-03-08T05:00:00.000Z");
    expect(iso(range.end)).toBe("2026-03-09T04:00:00.000Z");
  });

  test("handles the fall DST transition in New York", () => {
    const range = periodRange(
      "daily",
      new Date("2026-11-01T16:00:00Z"),
      "America/New_York",
      "mon",
    );

    expect(iso(range.start)).toBe("2026-11-01T04:00:00.000Z");
    expect(iso(range.end)).toBe("2026-11-02T05:00:00.000Z");
  });

  test("handles DST when the week starts on Sunday", () => {
    const monday = periodRange(
      "weekly",
      new Date("2026-03-10T16:00:00Z"),
      "America/New_York",
      "mon",
    );
    const sunday = periodRange(
      "weekly",
      new Date("2026-03-10T16:00:00Z"),
      "America/New_York",
      "sun",
    );

    expect(iso(monday.start)).toBe("2026-03-09T04:00:00.000Z");
    expect(iso(monday.end)).toBe("2026-03-16T04:00:00.000Z");
    expect(iso(sunday.start)).toBe("2026-03-08T05:00:00.000Z");
    expect(iso(sunday.end)).toBe("2026-03-15T04:00:00.000Z");
  });
});

describe("sessionMatchesGoal", () => {
  const filters = {
    tagIds: [TAG_A, TAG_B],
    categoryIds: [CAT_A, CAT_B],
    bookIds: [BOOK_A, BOOK_B],
  };

  test("primary matches everything", () => {
    expect(
      sessionMatchesGoal(
        { tagIds: [], categoryIds: [], bookIds: [] },
        { period: "primary", ...filters },
      ),
    ).toBe(true);
  });

  test("matches any id within a filter type", () => {
    expect(
      sessionMatchesGoal(
        { tagIds: [TAG_B], categoryIds: [], bookIds: [] },
        {
          period: "daily",
          tagIds: [TAG_A, TAG_B],
          categoryIds: [],
          bookIds: [],
        },
      ),
    ).toBe(true);
  });

  test("requires every non-empty filter type", () => {
    const goal = {
      period: "weekly" as const,
      tagIds: [TAG_A],
      categoryIds: [CAT_A],
      bookIds: [],
    };

    expect(
      sessionMatchesGoal(
        { tagIds: [TAG_A], categoryIds: [CAT_B], bookIds: [] },
        goal,
      ),
    ).toBe(false);
    expect(
      sessionMatchesGoal(
        { tagIds: [TAG_A], categoryIds: [CAT_A], bookIds: [] },
        goal,
      ),
    ).toBe(true);
  });

  test("ignores empty filter types", () => {
    expect(
      sessionMatchesGoal(
        { tagIds: [], categoryIds: [CAT_B], bookIds: [] },
        {
          period: "monthly",
          tagIds: [TAG_A],
          categoryIds: [],
          bookIds: [BOOK_A],
        },
      ),
    ).toBe(false);
  });
});

describe("goalProgress", () => {
  const now = new Date("2026-03-10T20:00:00Z");
  const goal = {
    id: "GOAL_A",
    period: "daily" as const,
    targetSec: 100,
    tagIds: [TAG_A],
    categoryIds: [],
    bookIds: [],
  };

  test("counts matching sessions inside the range only", () => {
    const progress = goalProgress(
      goal,
      [
        session("2026-03-10T18:00:00Z", 60, { tagIds: [TAG_A] }),
        session("2026-03-10T19:00:00Z", 700, { tagIds: [TAG_A] }),
        session("2026-03-10T19:30:00Z", 50, { tagIds: [TAG_B] }),
        session("2026-03-10T20:00:00Z", 1000, {
          tagIds: [TAG_A],
          counted: false,
        }),
        session("2026-03-11T18:00:00Z", 100, { tagIds: [TAG_A] }),
      ],
      now,
      "Asia/Dhaka",
      "mon",
    );

    expect(progress.spentSec).toBe(760);
    expect(progress.percent).toBe(760);
    expect(progress.remainingSec).toBe(0);
    expect(progress.met).toBe(true);
    expect(iso(progress.start)).toBe("2026-03-10T18:00:00.000Z");
    expect(iso(progress.end)).toBe("2026-03-11T18:00:00.000Z");
  });

  test("never caps percent at 100", () => {
    const progress = goalProgress(
      goal,
      [session("2026-03-10T19:00:00Z", 250, { tagIds: [TAG_A] })],
      now,
      "Asia/Dhaka",
      "mon",
    );

    expect(progress.percent).toBe(250);
  });
});

describe("dailyTotals", () => {
  test("sums counted sessions by local day", () => {
    const totals = dailyTotals(
      [
        session("2026-03-10T18:30:00Z", 60),
        session("2026-03-11T17:59:00Z", 90),
        session("2026-03-11T18:00:00Z", 120),
        session("2026-03-11T12:00:00Z", 300, { counted: false }),
      ],
      "Asia/Dhaka",
    );

    expect(totals.get("2026-03-11")).toBe(150);
    expect(totals.get("2026-03-12")).toBe(120);
    expect(totals.get("2026-03-10")).toBeUndefined();
  });
});

describe("computeStreak", () => {
  const todayKey = "2026-03-11";

  test("today's partial progress does not break the streak", () => {
    const totals = new Map([
      ["2026-03-10", 100],
      ["2026-03-09", 100],
      ["2026-03-08", 50],
    ]);

    expect(
      computeStreak({
        totals,
        todaySpentSec: 0,
        targetSec: 100,
        todayKey,
      }),
    ).toEqual({ streak: 2, capped: false, todayMet: false });

    expect(
      computeStreak({
        totals,
        todaySpentSec: 100,
        targetSec: 100,
        todayKey,
      }),
    ).toEqual({ streak: 3, capped: false, todayMet: true });
  });

  test("a gap breaks the streak", () => {
    const totals = new Map([
      ["2026-03-10", 0],
      ["2026-03-09", 100],
    ]);

    expect(
      computeStreak({
        totals,
        todaySpentSec: 100,
        targetSec: 100,
        todayKey,
      }),
    ).toEqual({ streak: 1, capped: false, todayMet: true });
  });

  test("caps the run at the lookback window", () => {
    const totals = new Map([
      ["2026-03-10", 100],
      ["2026-03-09", 100],
      ["2026-03-08", 100],
    ]);

    expect(
      computeStreak({
        totals,
        todaySpentSec: 100,
        targetSec: 100,
        todayKey,
        lookbackDays: 3,
      }),
    ).toEqual({ streak: 4, capped: true, todayMet: true });
  });

  test("returns zero for an empty history", () => {
    expect(
      computeStreak({
        totals: new Map(),
        todaySpentSec: 0,
        targetSec: 100,
        todayKey,
      }),
    ).toEqual({ streak: 0, capped: false, todayMet: false });
  });
});

describe("autoGoalLabel", () => {
  test("uses filter names and the period", () => {
    expect(
      autoGoalLabel({ period: "daily", targetSec: 7200 }, ["Maths", "Reading"]),
    ).toBe("Maths + Reading · DAILY 2H");
  });

  test("labels the primary goal in daily terms", () => {
    expect(autoGoalLabel({ period: "primary", targetSec: 21600 }, [])).toBe(
      "PRIMARY · DAILY 6H",
    );
  });

  test("prefers an explicit name", () => {
    expect(
      autoGoalLabel({ period: "weekly", targetSec: 3600, name: "Deep work" }, [
        "Maths",
      ]),
    ).toBe("Deep work");
  });
});
