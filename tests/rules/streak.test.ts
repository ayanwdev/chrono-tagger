import { readFileSync } from "node:fs";
import { afterAll, beforeAll, describe, test } from "bun:test";
import {
  assertFails,
  assertSucceeds,
  initializeTestEnvironment,
  type RulesTestEnvironment,
} from "@firebase/rules-unit-testing";
import {
  deleteDoc,
  doc,
  getDoc,
  serverTimestamp,
  setDoc,
  updateDoc,
} from "firebase/firestore";

const OWNER = "user-a";
const OTHER = "user-b";

let testEnv: RulesTestEnvironment;

function dbFor(uid: string) {
  return testEnv.authenticatedContext(uid).firestore();
}

function dayData(overrides: Record<string, unknown> = {}) {
  return {
    totalSec: 3_600,
    sessionCount: 2,
    requiredSec: 3_600,
    modifiedAt: serverTimestamp(),
    ...overrides,
  };
}

function streakData(overrides: Record<string, unknown> = {}) {
  return {
    targetDays: 30,
    minSec: 3_600,
    restWeekdays: [],
    best: 0,
    modifiedAt: serverTimestamp(),
    ...overrides,
  };
}

beforeAll(async () => {
  testEnv = await initializeTestEnvironment({
    projectId: "chrono-tagger-streak-rules-test",
    firestore: {
      host: "127.0.0.1",
      port: 8080,
      rules: readFileSync("firestore.rules", "utf8"),
    },
  });
});

afterAll(async () => {
  await testEnv?.cleanup();
});

describe("days", () => {
  test("allows a valid day doc and read", async () => {
    const db = dbFor(OWNER);
    const ref = doc(db, "users", OWNER, "days", "2026-03-10");

    await assertSucceeds(setDoc(ref, dayData()));
    await assertSucceeds(getDoc(ref));
  });

  test("allows an update with zeroed totals", async () => {
    const db = dbFor(OWNER);
    const ref = doc(db, "users", OWNER, "days", "2026-03-10");

    await assertSucceeds(
      setDoc(ref, dayData({ totalSec: 0, sessionCount: 0 })),
    );
    await assertSucceeds(
      setDoc(doc(db, "users", OWNER, "days", "2026-03-11"), dayData()),
    );
  });

  test("denies a bad day id", async () => {
    const db = dbFor(OWNER);

    await assertFails(
      setDoc(doc(db, "users", OWNER, "days", "10-03-2026"), dayData()),
    );
    await assertFails(
      setDoc(doc(db, "users", OWNER, "days", "2026-3-10"), dayData()),
    );
  });

  test("denies negative or oversized totals", async () => {
    const db = dbFor(OWNER);

    await assertFails(
      setDoc(
        doc(db, "users", OWNER, "days", "2026-03-12"),
        dayData({ totalSec: -1 }),
      ),
    );
    await assertFails(
      setDoc(
        doc(db, "users", OWNER, "days", "2026-03-13"),
        dayData({ totalSec: 604_801 }),
      ),
    );
    await assertFails(
      setDoc(
        doc(db, "users", OWNER, "days", "2026-03-14"),
        dayData({ sessionCount: 1_001 }),
      ),
    );
    await assertFails(
      setDoc(
        doc(db, "users", OWNER, "days", "2026-03-15"),
        dayData({ requiredSec: 59 }),
      ),
    );
  });

  test("denies a delete and another user's data", async () => {
    const db = dbFor(OWNER);

    await assertFails(deleteDoc(doc(db, "users", OWNER, "days", "2026-03-10")));

    const other = dbFor(OTHER);
    await assertFails(
      setDoc(doc(other, "users", OWNER, "days", "2026-03-16"), dayData()),
    );
    await assertFails(getDoc(doc(other, "users", OWNER, "days", "2026-03-10")));
  });
});

describe("state/streak", () => {
  test("allows create and read", async () => {
    const db = dbFor(OWNER);
    const ref = doc(db, "users", OWNER, "state", "streak");

    await assertSucceeds(setDoc(ref, streakData()));
    await assertSucceeds(getDoc(ref));
  });

  test("allows raising the best record", async () => {
    const db = dbFor(OWNER);

    await assertSucceeds(
      updateDoc(doc(db, "users", OWNER, "state", "streak"), {
        best: 12,
        bestEndedOn: "2026-03-10",
        modifiedAt: serverTimestamp(),
      }),
    );
  });

  test("allows resetting the best record to 0", async () => {
    const db = dbFor(OWNER);

    await assertSucceeds(
      updateDoc(doc(db, "users", OWNER, "state", "streak"), {
        best: 0,
        modifiedAt: serverTimestamp(),
      }),
    );
  });

  test("denies lowering best to a non-zero value", async () => {
    const db = dbFor(OWNER);
    const ref = doc(db, "users", OWNER, "state", "streak");

    await assertSucceeds(
      setDoc(ref, streakData({ best: 12, bestEndedOn: "2026-03-10" })),
    );

    await assertFails(
      updateDoc(ref, { best: 5, modifiedAt: serverTimestamp() }),
    );
  });

  test("denies seven rest days", async () => {
    const db = dbFor(OWNER);

    await assertFails(
      setDoc(
        doc(db, "users", OWNER, "state", "streak"),
        streakData({
          restWeekdays: ["mon", "tue", "wed", "thu", "fri", "sat", "sun"],
        }),
      ),
    );
  });

  test("denies duplicate or unknown weekdays and missing bestEndedOn", async () => {
    const db = dbFor(OWNER);

    await assertFails(
      setDoc(
        doc(db, "users", OWNER, "state", "streak"),
        streakData({ restWeekdays: ["mon", "mon"] }),
      ),
    );
    await assertFails(
      setDoc(
        doc(db, "users", OWNER, "state", "streak"),
        streakData({ restWeekdays: ["monday"] }),
      ),
    );
    await assertFails(
      setDoc(
        doc(db, "users", OWNER, "state", "streak"),
        streakData({ best: 5 }),
      ),
    );
  });

  test("denies a delete and another user's data", async () => {
    const db = dbFor(OWNER);

    await assertFails(deleteDoc(doc(db, "users", OWNER, "state", "streak")));

    const other = dbFor(OTHER);
    await assertFails(
      setDoc(doc(other, "users", OWNER, "state", "streak"), streakData()),
    );
  });
});
