import { describe, expect, test } from "bun:test";
import { formatHoursShort } from "@/lib/format";

describe("formatHoursShort", () => {
  test("uses minutes under an hour", () => {
    expect(formatHoursShort(59)).toBe("0m");
    expect(formatHoursShort(3_599)).toBe("59m");
  });

  test("uses hours rounded to one decimal", () => {
    expect(formatHoursShort(3_600)).toBe("1h");
    expect(formatHoursShort(9_720)).toBe("2.7h");
    expect(formatHoursShort(21_600)).toBe("6h");
  });
});
