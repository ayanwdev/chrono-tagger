import { describe, expect, test } from "bun:test";
import {
  MAX_SESSION_SEC,
  checkSessionTimes,
  computeSessionTimes,
  contributionSec,
  diffProjectContributions,
  normalizePauses,
} from "@/lib/session-utils";

describe("contributionSec", () => {
  test("returns the duration for counted sessions", () => {
    expect(contributionSec({ counted: true, durationSec: 120 })).toBe(120);
  });

  test("returns zero for uncounted sessions", () => {
    expect(contributionSec({ counted: false, durationSec: 120 })).toBe(0);
  });
});

describe("diffProjectContributions", () => {
  test("returns zero deltas only for changed projects", () => {
    const before = new Map([
      ["a", 100],
      ["b", 50],
    ]);
    const after = new Map([
      ["a", 100],
      ["b", 0],
      ["c", 30],
    ]);

    expect([...diffProjectContributions(before, after)]).toEqual([
      ["b", -50],
      ["c", 30],
    ]);
  });

  test("treats missing ids as zero", () => {
    expect([
      ...diffProjectContributions(new Map(), new Map([["a", 5]])),
    ]).toEqual([["a", 5]]);
    expect([
      ...diffProjectContributions(new Map([["a", 5]]), new Map()),
    ]).toEqual([["a", -5]]);
  });
});

describe("checkSessionTimes", () => {
  const now = new Date("2026-01-01T12:00:00Z");

  test("accepts a valid range", () => {
    expect(
      checkSessionTimes({
        startedAt: new Date(now.getTime() - 60_000),
        endedAt: now,
        now,
      }),
    ).toEqual({ ok: true });
  });

  test("rejects a missing or invalid start", () => {
    expect(
      checkSessionTimes({
        startedAt: new Date(Number.NaN),
        endedAt: now,
        now,
      }),
    ).toMatchObject({ ok: false, field: "startedAt" });
  });

  test("rejects end before start", () => {
    expect(
      checkSessionTimes({ startedAt: now, endedAt: now, now }),
    ).toMatchObject({ ok: false, field: "endedAt" });
  });

  test("rejects a future end outside the skew", () => {
    expect(
      checkSessionTimes({
        startedAt: new Date(now.getTime() - 60_000),
        endedAt: new Date(now.getTime() + 10 * 60_000),
        now,
      }),
    ).toMatchObject({ ok: false, field: "endedAt" });
  });

  test("rejects spans over 24 hours", () => {
    expect(
      checkSessionTimes({
        startedAt: new Date(now.getTime() - (MAX_SESSION_SEC + 1) * 1000),
        endedAt: now,
        now,
      }),
    ).toMatchObject({ ok: false, field: "endedAt" });
  });
});

describe("pause helpers", () => {
  test("normalizes, clamps, sorts and merges pauses", () => {
    const pauses = normalizePauses(
      [
        { start: new Date(15_000), end: new Date(25_000) },
        { start: new Date(5_000), end: new Date(12_000) },
        { start: new Date(10_000), end: new Date(20_000) },
        { start: new Date(90_000), end: new Date(120_000) },
      ],
      10_000,
      100_000,
    );

    expect(
      pauses.map((pause) => [pause.start.getTime(), pause.end.getTime()]),
    ).toEqual([
      [10_000, 25_000],
      [90_000, 100_000],
    ]);
  });

  test("computes duration and paused seconds", () => {
    expect(
      computeSessionTimes({
        startedAtMs: 0,
        endedAtMs: 120_000,
        pauses: [{ start: new Date(30_000), end: new Date(55_500) }],
      }),
    ).toEqual({
      pauses: [{ start: new Date(30_000), end: new Date(55_500) }],
      pausedSec: 25,
      durationSec: 94,
    });
  });
});
