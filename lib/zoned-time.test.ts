import { describe, expect, test } from "bun:test";
import { formatInTimeZone } from "date-fns-tz";
import { zonedWallTimeToDate } from "@/lib/zoned-time";

function iso(dayKey: string, hour: number, minute: number, timezone: string) {
  return zonedWallTimeToDate(dayKey, hour, minute, timezone).toISOString();
}

describe("zonedWallTimeToDate", () => {
  test("builds a wall time in Asia/Dhaka", () => {
    expect(iso("2026-10-20", 22, 45, "Asia/Dhaka")).toBe(
      "2026-10-20T16:45:00.000Z",
    );
    expect(iso("2026-10-20", 0, 0, "Asia/Dhaka")).toBe(
      "2026-10-19T18:00:00.000Z",
    );
  });

  test("handles the New York spring transition", () => {
    // 02:30 does not exist; it moves forward to the first valid minute.
    const date = zonedWallTimeToDate("2026-03-08", 2, 30, "America/New_York");

    expect(date.toISOString()).toBe("2026-03-08T07:00:00.000Z");
    expect(formatInTimeZone(date, "America/New_York", "HH:mm")).toBe("03:00");
  });

  test("keeps valid hours on both sides of the spring transition", () => {
    expect(iso("2026-03-08", 1, 30, "America/New_York")).toBe(
      "2026-03-08T06:30:00.000Z",
    );
    expect(iso("2026-03-08", 3, 30, "America/New_York")).toBe(
      "2026-03-08T07:30:00.000Z",
    );
  });

  test("picks the earlier instant for the New York fall overlap", () => {
    expect(iso("2026-11-01", 1, 30, "America/New_York")).toBe(
      "2026-11-01T05:30:00.000Z",
    );
    expect(iso("2026-11-01", 2, 30, "America/New_York")).toBe(
      "2026-11-01T07:30:00.000Z",
    );
  });

  test("returns an invalid date for bad input", () => {
    expect(
      Number.isNaN(zonedWallTimeToDate("2026-13-40", 10, 0, "UTC").getTime()),
    ).toBe(true);
    expect(
      Number.isNaN(zonedWallTimeToDate("2026-10-20", 24, 0, "UTC").getTime()),
    ).toBe(true);
  });
});
