import { describe, expect, test } from "bun:test";
import { APP_TITLE, PAUSE, PLAY, getTimerTitle } from "@/lib/timer-title";

describe("getTimerTitle", () => {
  test("uses the app title when loading or idle", () => {
    expect(getTimerTitle("loading", 0)).toBe(APP_TITLE);
    expect(getTimerTitle("idle", 0)).toBe(APP_TITLE);
  });

  test("uses the play symbol while running", () => {
    expect(getTimerTitle("running", 3725)).toBe(`${PLAY} 01:02:05`);
  });

  test("uses the pause symbol while paused", () => {
    expect(getTimerTitle("paused", 59)).toBe(`${PAUSE} 00:00:59`);
  });

  test("keeps three-digit hours", () => {
    expect(getTimerTitle("running", 360_000)).toBe(`${PLAY} 100:00:00`);
  });
});
