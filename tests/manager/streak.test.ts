import { afterAll, beforeAll, describe, expect, mock, test } from "bun:test";
import {
  initializeTestEnvironment,
  type RulesTestEnvironment,
} from "@firebase/rules-unit-testing";
import { Timestamp, doc, getDoc, setDoc, updateDoc } from "@firebase/firestore";
import type { createSessionManager } from "@/lib/managers/session";
import type { createStreakManager } from "@/lib/managers/streak";
import { computeStreak } from "@/lib/streak-utils";

const OWNER = "streak-user";
const TAG_A = "TAG_aaaaaaaaaaaaaaaaaaaa";

let testEnv: RulesTestEnvironment;
let sessions: ReturnType<typeof createSessionManager>;
let streak: ReturnType<typeof createStreakManager>;
type TestFirestore = ReturnType<
  ReturnType<RulesTestEnvironment["unauthenticatedContext"]>["firestore"]
>;

let adminDb: TestFirestore;

async function readDay(key: string) {
  const snapshot = await getDoc(doc(adminDb, "users", OWNER, "days", key));

  return snapshot.exists() ? snapshot.data() : null;
}

beforeAll(async () => {
  testEnv = await initializeTestEnvironment({
    projectId: "chrono-tagger-streak-manager-test",
    firestore: {
      host: "127.0.0.1",
      port: 8080,
      rules: `rules_version = '2'; service cloud.firestore {
        match /databases/{database}/documents {
          match /{document=**} { allow read, write: if true; }
        }
      }`,
    },
  });

  adminDb = testEnv.unauthenticatedContext().firestore();

  await setDoc(doc(adminDb, "users", OWNER, "tags", TAG_A), {
    name: "Tag A",
    nameLower: "tag a",
    billable: false,
    lastUsedAt: null,
    createdAt: Timestamp.now(),
    modifiedAt: Timestamp.now(),
    deletedAt: null,
  });

  mock.module("@/lib/firebase", () => ({ db: adminDb }));

  const sessionModule = await import("@/lib/managers/session");
  const streakModule = await import("@/lib/managers/streak");

  sessions = sessionModule.createSessionManager(OWNER, "UTC");
  streak = streakModule.createStreakManager(OWNER, "UTC");
});

afterAll(async () => {
  await testEnv?.cleanup();
});

describe("session day totals", () => {
  test("a counted session writes the day doc and its stored day", async () => {
    const startedAt = new Date("2026-03-10T10:00:00Z");
    const endedAt = new Date("2026-03-10T11:00:00Z");
    const created = await sessions.createSession({ startedAt, endedAt });

    expect(created.day).toBe("2026-03-10");
    expect(created.counted).toBe(true);
    expect(await readDay("2026-03-10")).toMatchObject({
      totalSec: 3_600,
      sessionCount: 1,
      requiredSec: 3_600,
    });
  });

  test("an uncounted session writes no day doc", async () => {
    const startedAt = new Date("2026-03-11T10:00:00Z");
    const endedAt = new Date("2026-03-11T10:00:59Z");
    const created = await sessions.createSession({ startedAt, endedAt });

    expect(created.counted).toBe(false);
    expect(await readDay("2026-03-11")).toBeNull();
  });

  test("editing across midnight moves the totals", async () => {
    const startedAt = new Date("2026-03-12T22:00:00Z");
    const endedAt = new Date("2026-03-12T23:00:00Z");
    const created = await sessions.createSession({ startedAt, endedAt });

    expect(await readDay("2026-03-12")).toMatchObject({
      totalSec: 3_600,
      sessionCount: 1,
    });

    const moved = await sessions.updateSession(created.id, {
      startedAt: new Date("2026-03-13T00:30:00Z"),
      endedAt: new Date("2026-03-13T01:30:00Z"),
    });

    expect(moved.day).toBe("2026-03-13");
    expect(await readDay("2026-03-12")).toMatchObject({
      totalSec: 0,
      sessionCount: 0,
    });
    expect(await readDay("2026-03-13")).toMatchObject({
      totalSec: 3_600,
      sessionCount: 1,
    });
  });

  test("delete removes and restore adds back the contribution", async () => {
    const startedAt = new Date("2026-03-14T09:00:00Z");
    const endedAt = new Date("2026-03-14T10:00:00Z");
    const created = await sessions.createSession({ startedAt, endedAt });

    await sessions.deleteSession(created.id);
    expect(await readDay("2026-03-14")).toMatchObject({
      totalSec: 0,
      sessionCount: 0,
    });

    await sessions.restoreSession(created.id);
    expect(await readDay("2026-03-14")).toMatchObject({
      totalSec: 3_600,
      sessionCount: 1,
    });
  });

  test("a flip below 60 seconds removes the contribution", async () => {
    const startedAt = new Date("2026-03-15T09:00:00Z");
    const endedAt = new Date("2026-03-15T10:00:00Z");
    const created = await sessions.createSession({ startedAt, endedAt });

    const shortened = await sessions.updateSession(created.id, {
      endedAt: new Date("2026-03-15T09:00:59Z"),
    });

    expect(shortened.counted).toBe(false);
    expect(await readDay("2026-03-15")).toMatchObject({
      totalSec: 0,
      sessionCount: 0,
    });
  });
});

describe("streak settings", () => {
  test("defaults when the doc is missing", async () => {
    const settings = await streak.getSettings();

    expect(settings).toEqual({
      targetDays: 30,
      minSec: 3_600,
      restWeekdays: [],
      best: 0,
    });
  });

  test("updates settings and validates", async () => {
    const updated = await streak.updateSettings({
      targetDays: 60,
      minSec: 1_800,
      restWeekdays: ["sat", "sun"],
    });

    expect(updated.targetDays).toBe(60);
    expect(updated.minSec).toBe(1_800);
    expect(updated.restWeekdays).toEqual(["sat", "sun"]);
    expect(updated.best).toBe(0);

    await expect(
      streak.updateSettings({ targetDays: 0 }),
    ).rejects.toMatchObject({ code: "validation", field: "targetDays" });
    await expect(streak.updateSettings({ minSec: 59 })).rejects.toMatchObject({
      code: "validation",
      field: "minSec",
    });
    await expect(
      streak.updateSettings({
        restWeekdays: ["mon", "tue", "wed", "thu", "fri", "sat", "sun"],
      }),
    ).rejects.toMatchObject({ code: "validation", field: "restWeekdays" });
    await expect(
      streak.updateSettings({ restWeekdays: ["mon", "mon"] }),
    ).rejects.toMatchObject({ code: "validation", field: "restWeekdays" });
  });

  test("records a best that only rises, then resets", async () => {
    expect(await streak.recordBest(7, "2026-03-10")).toBe(true);
    expect(await streak.recordBest(5, "2026-03-01")).toBe(false);

    const settings = await streak.getSettings();

    expect(settings.best).toBe(7);
    expect(settings.bestEndedOn).toBe("2026-03-10");

    await streak.resetBest();
    const reset = await streak.getSettings();

    expect(reset.best).toBe(0);
    expect(reset.bestEndedOn).toBeUndefined();
  });

  test("a new minimum does not rewrite finished days", async () => {
    const endedAt = new Date("2026-03-16T09:00:00Z");
    const startedAt = new Date("2026-03-16T08:59:00Z");
    const created = await sessions.createSession({ startedAt, endedAt });

    expect(await readDay("2026-03-16")).toMatchObject({ requiredSec: 1_800 });

    await streak.updateSettings({ minSec: 10_800 });
    await sessions.updateSession(created.id, {
      endedAt: new Date("2026-03-16T09:01:00Z"),
    });

    // The day is only rewritten on a session write, and then carries the new
    // minimum for future writes; totalSec alone does not change.
    expect((await readDay("2026-03-16"))?.totalSec).toBe(120);
  });
});

describe("live streak derivation", () => {
  test("subscribeDays reflects a new session and the derived streak", async () => {
    const settings = await streak.updateSettings({ minSec: 3_600 });
    const startedAt = new Date("2026-03-17T09:00:00Z");
    const endedAt = new Date("2026-03-17T10:30:00Z");

    await sessions.createSession({ startedAt, endedAt });

    const days = await new Promise<Map<string, { totalSec: number }>>(
      (resolve) => {
        const unsubscribe = streak.subscribeDays(
          "2026-03-17",
          "2026-03-17",
          (next) => {
            unsubscribe();
            resolve(next);
          },
          () => {
            unsubscribe();
            resolve(new Map());
          },
        );
      },
    );

    expect(days.get("2026-03-17")?.totalSec).toBe(5_400);

    const derived = computeStreak({
      days: new Map(
        [...days].map(([key, value]) => [key, { totalSec: value.totalSec }]),
      ),
      settings: {
        minSec: settings.minSec,
        restWeekdays: settings.restWeekdays,
      },
      todayKey: "2026-03-17",
    });

    expect(derived.streak).toBe(1);
    expect(derived.todayMet).toBe(true);
  });

  test("a new best survives deleting the session that set it", async () => {
    const startedAt = new Date("2026-03-18T09:00:00Z");
    const endedAt = new Date("2026-03-18T10:00:00Z");
    const created = await sessions.createSession({ startedAt, endedAt });

    expect(await streak.recordBest(4, "2026-03-18")).toBe(true);
    await sessions.deleteSession(created.id);

    const settings = await streak.getSettings();

    expect(settings.best).toBe(4);
    expect(settings.bestEndedOn).toBe("2026-03-18");
  });
});

describe("rebuildDays", () => {
  test("fills a legacy session that has no day field", async () => {
    const startedAt = new Date("2026-03-19T09:00:00Z");
    const endedAt = new Date("2026-03-19T09:20:00Z");
    const created = await sessions.createSession({ startedAt, endedAt });

    await updateDoc(doc(adminDb, "users", OWNER, "sessions", created.id), {
      day: null,
    });

    const result = await streak.rebuildDays({
      fromKey: "2026-03-19",
      toKey: "2026-03-19",
      fillMissingDay: true,
    });

    expect(result.fixed).toBeGreaterThan(0);

    const sessionSnapshot = await getDoc(
      doc(adminDb, "users", OWNER, "sessions", created.id),
    );
    expect(sessionSnapshot.data()?.day).toBe("2026-03-19");
    expect(await readDay("2026-03-19")).toMatchObject({
      totalSec: 1_200,
      sessionCount: 1,
    });
  });

  test("skips a legacy session that cannot satisfy the update rules", async () => {
    const startedAt = new Date("2026-03-20T09:00:00Z");
    const endedAt = new Date("2026-03-20T09:20:00Z");
    const created = await sessions.createSession({ startedAt, endedAt });
    const { deleteField, deleteDoc } = await import("@firebase/firestore");

    // Pre-list docs lack `projectIds`, so the current rules can never accept an
    // update for them. The repair must not fail because of that.
    await updateDoc(doc(adminDb, "users", OWNER, "sessions", created.id), {
      day: deleteField(),
      projectIds: deleteField(),
    });
    await deleteDoc(doc(adminDb, "users", OWNER, "days", "2026-03-20"));

    const result = await streak.rebuildDays({
      fromKey: "2026-03-20",
      toKey: "2026-03-20",
      fillMissingDay: true,
    });

    expect(await readDay("2026-03-20")).toMatchObject({
      totalSec: 1_200,
      sessionCount: 1,
    });

    const sessionSnapshot = await getDoc(
      doc(adminDb, "users", OWNER, "sessions", created.id),
    );
    expect(sessionSnapshot.data()?.day).toBeUndefined();
    expect(result.fixed).toBe(1);
  });

  test("repairs a corrupted total and reports checked/fixed", async () => {
    await updateDoc(doc(adminDb, "users", OWNER, "days", "2026-03-10"), {
      totalSec: 1,
      sessionCount: 9,
    });

    const before = await readDay("2026-03-10");
    expect(before).toMatchObject({ totalSec: 1, sessionCount: 9 });

    const result = await streak.rebuildDays({
      fromKey: "2026-03-10",
      toKey: "2026-03-16",
    });

    expect(result.checked).toBeGreaterThan(0);
    expect(result.fixed).toBeGreaterThan(0);

    const after = await readDay("2026-03-10");
    expect(after).toMatchObject({ totalSec: 3_600, sessionCount: 1 });
  });

  test("seeds an account whose sessions predate the days collection", async () => {
    const { deleteDoc } = await import("@firebase/firestore");
    const startedAt = new Date("2026-03-22T09:00:00Z");
    const endedAt = new Date("2026-03-22T10:30:00Z");
    const created = await sessions.createSession({ startedAt, endedAt });

    // Simulate the pre-streak state: real counted sessions, no day docs at all.
    await deleteDoc(doc(adminDb, "users", OWNER, "days", "2026-03-22"));
    expect(await readDay("2026-03-22")).toBeNull();

    const result = await streak.rebuildDays({ fillMissingDay: true });

    expect(result.checked).toBeGreaterThan(0);
    expect(await readDay("2026-03-22")).toMatchObject({
      totalSec: 5_400,
      sessionCount: 1,
      requiredSec: 3_600,
    });

    const sessionSnapshot = await getDoc(
      doc(adminDb, "users", OWNER, "sessions", created.id),
    );
    expect(sessionSnapshot.data()?.day).toBe("2026-03-22");
  });
});
