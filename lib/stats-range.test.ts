import { describe, expect, test } from "bun:test";
import { rangeToWindow } from "@/lib/stats-range";

const now = new Date("2026-10-20T20:00:00Z");

function iso(date: Date | undefined): string | undefined {
  return date?.toISOString();
}

describe("rangeToWindow", () => {
  test("last 7 days includes today in the local timezone", () => {
    const window = rangeToWindow("LAST_7D", now, "Asia/Dhaka");

    // 2026-10-21 locally; 6 days back is 2026-10-15 local midnight.
    expect(iso(window.from)).toBe("2026-10-14T18:00:00.000Z");
    expect(iso(window.to)).toBe("2026-10-21T18:00:00.000Z");
  });

  test("last 30 days is the default window", () => {
    const window = rangeToWindow("LAST_30D", now, "Asia/Dhaka");

    expect(iso(window.from)).toBe("2026-09-21T18:00:00.000Z");
    expect(iso(window.to)).toBe("2026-10-21T18:00:00.000Z");
  });

  test("this month starts on the first local day", () => {
    const window = rangeToWindow("THIS_MONTH", now, "Asia/Dhaka");

    expect(iso(window.from)).toBe("2026-09-30T18:00:00.000Z");
    expect(iso(window.to)).toBe("2026-10-21T18:00:00.000Z");
  });

  test("this year starts on January 1 local", () => {
    const window = rangeToWindow("THIS_YEAR", now, "Asia/Dhaka");

    expect(iso(window.from)).toBe("2025-12-31T18:00:00.000Z");
    expect(iso(window.to)).toBe("2026-10-21T18:00:00.000Z");
  });

  test("all time has no upper bound", () => {
    const window = rangeToWindow("ALL", now, "Asia/Dhaka");

    expect(iso(window.from)).toBe("1970-01-01T00:00:00.000Z");
    expect(window.to).toBeUndefined();
  });

  test("windows follow the local calendar in New York", () => {
    const window = rangeToWindow(
      "LAST_7D",
      new Date("2026-03-09T04:30:00Z"),
      "America/New_York",
    );

    expect(iso(window.from)).toBe("2026-03-03T05:00:00.000Z");
    expect(iso(window.to)).toBe("2026-03-10T04:00:00.000Z");
  });
});
