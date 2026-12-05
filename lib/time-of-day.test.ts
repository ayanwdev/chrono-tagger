import { describe, expect, test } from "bun:test";
import { formatTimeOfDay, parseTimeOfDay } from "@/lib/time-of-day";

describe("parseTimeOfDay", () => {
  test("parses 24-hour clock", () => {
    expect(parseTimeOfDay("22:45")).toEqual({ hour: 22, minute: 45 });
    expect(parseTimeOfDay("00:05")).toEqual({ hour: 0, minute: 5 });
    expect(parseTimeOfDay("9:07")).toEqual({ hour: 9, minute: 7 });
  });

  test("parses lowercase and spaced meridiem", () => {
    expect(parseTimeOfDay("10:45 pm")).toEqual({ hour: 22, minute: 45 });
    expect(parseTimeOfDay("10:45pm")).toEqual({ hour: 22, minute: 45 });
    expect(parseTimeOfDay("10 PM")).toEqual({ hour: 22, minute: 0 });
  });

  test("parses compact digits", () => {
    expect(parseTimeOfDay("1045")).toEqual({ hour: 10, minute: 45 });
    expect(parseTimeOfDay("930")).toEqual({ hour: 9, minute: 30 });
    expect(parseTimeOfDay("0045")).toEqual({ hour: 0, minute: 45 });
  });

  test("handles midnight and noon", () => {
    expect(parseTimeOfDay("12am")).toEqual({ hour: 0, minute: 0 });
    expect(parseTimeOfDay("12pm")).toEqual({ hour: 12, minute: 0 });
    expect(parseTimeOfDay("12:30 am")).toEqual({ hour: 0, minute: 30 });
    expect(parseTimeOfDay("12:30 pm")).toEqual({ hour: 12, minute: 30 });
  });

  test("rejects invalid input", () => {
    expect(parseTimeOfDay("")).toBeNull();
    expect(parseTimeOfDay("  ")).toBeNull();
    expect(parseTimeOfDay("25:00")).toBeNull();
    expect(parseTimeOfDay("10:75")).toBeNull();
    expect(parseTimeOfDay("13pm")).toBeNull();
    expect(parseTimeOfDay("0am")).toBeNull();
    expect(parseTimeOfDay("10")).toBeNull();
    expect(parseTimeOfDay("2460")).toBeNull();
    expect(parseTimeOfDay("ten pm")).toBeNull();
    expect(parseTimeOfDay("10:45 pmm")).toBeNull();
  });
});

describe("formatTimeOfDay", () => {
  test("formats across midnight and noon", () => {
    expect(formatTimeOfDay({ hour: 0, minute: 0 })).toBe("12:00 AM");
    expect(formatTimeOfDay({ hour: 10, minute: 45 })).toBe("10:45 AM");
    expect(formatTimeOfDay({ hour: 12, minute: 0 })).toBe("12:00 PM");
    expect(formatTimeOfDay({ hour: 22, minute: 8 })).toBe("10:08 PM");
  });
});
