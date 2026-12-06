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
const TAG_A = "TAG_aaaaaaaaaaaaaaaaaaaa";
const TAG_B = "TAG_bbbbbbbbbbbbbbbbbbbb";
const TAG_C = "TAG_cccccccccccccccccccc";

const DAILY_GOAL = "GOAL_aaaaaaaaaaaaaaaaaaaa";
const DELETE_GOAL = "GOAL_bbbbbbbbbbbbbbbbbbbb";
const NO_FILTER_GOAL = "GOAL_cccccccccccccccccccc";
const WEEKLY_GOAL = "GOAL_dddddddddddddddddddd";
const SHORT_GOAL = "GOAL_eeeeeeeeeeeeeeeeeeee";
const STREAK_GOAL = "GOAL_ffffffffffffffffffff";
const DELETE_TEST_GOAL = "GOAL_gggggggggggggggggggg";

let testEnv: RulesTestEnvironment;

function dbFor(uid: string) {
  return testEnv.authenticatedContext(uid).firestore();
}

function goalData(overrides: Record<string, unknown> = {}) {
  return {
    period: "daily",
    targetSec: 3_600,
    tagIds: [TAG_A],
    categoryIds: [],
    bookIds: [],
    createdAt: serverTimestamp(),
    modifiedAt: serverTimestamp(),
    deletedAt: null,
    ...overrides,
  };
}

function primaryData(overrides: Record<string, unknown> = {}) {
  return {
    period: "primary",
    targetSec: 21_600,
    tagIds: [],
    categoryIds: [],
    bookIds: [],
    createdAt: serverTimestamp(),
    modifiedAt: serverTimestamp(),
    deletedAt: null,
    ...overrides,
  };
}

beforeAll(async () => {
  testEnv = await initializeTestEnvironment({
    projectId: "chrono-tagger-goals-rules-test",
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

describe("goals", () => {
  test("allows the primary goal with empty filters", async () => {
    const db = dbFor(OWNER);

    await assertSucceeds(
      setDoc(doc(db, "users", OWNER, "goals", "primary"), primaryData()),
    );
  });

  test("allows a daily goal with a tag", async () => {
    const db = dbFor(OWNER);

    await assertSucceeds(
      setDoc(doc(db, "users", OWNER, "goals", DAILY_GOAL), goalData()),
    );
  });

  test("allows a soft delete and revive", async () => {
    const db = dbFor(OWNER);
    const ref = doc(db, "users", OWNER, "goals", DELETE_GOAL);

    await assertSucceeds(setDoc(ref, goalData()));
    await assertSucceeds(
      updateDoc(ref, {
        deletedAt: serverTimestamp(),
        modifiedAt: serverTimestamp(),
      }),
    );
    await assertSucceeds(
      updateDoc(ref, {
        deletedAt: null,
        modifiedAt: serverTimestamp(),
      }),
    );
  });

  test("denies period daily at id primary", async () => {
    const db = dbFor(OWNER);

    await assertFails(
      setDoc(
        doc(db, "users", OWNER, "goals", "primary"),
        primaryData({ period: "daily", tagIds: [] }),
      ),
    );
  });

  test("denies the primary goal with a tag", async () => {
    const db = dbFor(OWNER);

    await assertFails(
      setDoc(
        doc(db, "users", OWNER, "goals", "primary"),
        primaryData({ tagIds: [TAG_A] }),
      ),
    );
  });

  test("denies a non-primary goal without filters", async () => {
    const db = dbFor(OWNER);

    await assertFails(
      setDoc(
        doc(db, "users", OWNER, "goals", NO_FILTER_GOAL),
        goalData({ tagIds: [] }),
      ),
    );
  });

  test("denies more than two tags", async () => {
    const db = dbFor(OWNER);

    await assertFails(
      setDoc(
        doc(db, "users", OWNER, "goals", "GOAL_hhhhhhhhhhhhhhhhhhhh"),
        goalData({ tagIds: [TAG_A, TAG_B, TAG_C] }),
      ),
    );
  });

  test("denies a weekly target over 604,800 seconds", async () => {
    const db = dbFor(OWNER);

    await assertFails(
      setDoc(
        doc(db, "users", OWNER, "goals", WEEKLY_GOAL),
        goalData({ period: "weekly", targetSec: 604_801 }),
      ),
    );
  });

  test("denies a daily target under 60 seconds", async () => {
    const db = dbFor(OWNER);

    await assertFails(
      setDoc(
        doc(db, "users", OWNER, "goals", SHORT_GOAL),
        goalData({ targetSec: 59 }),
      ),
    );
  });

  test("denies the removed streakTargetDays field", async () => {
    const db = dbFor(OWNER);

    await assertFails(
      setDoc(
        doc(db, "users", OWNER, "goals", STREAK_GOAL),
        goalData({ streakTargetDays: 30 }),
      ),
    );
    await assertFails(
      setDoc(
        doc(db, "users", OWNER, "goals", "primary"),
        primaryData({ streakTargetDays: 30 }),
      ),
    );
  });

  test("denies a wrong id prefix", async () => {
    const db = dbFor(OWNER);

    await assertFails(
      setDoc(doc(db, "users", OWNER, "goals", "not-a-goal"), goalData()),
    );
  });

  test("denies another user's data", async () => {
    const db = dbFor(OTHER);

    await assertFails(
      setDoc(
        doc(db, "users", OWNER, "goals", "GOAL_iiiiiiiiiiiiiiiiiiii"),
        goalData(),
      ),
    );
    await assertFails(getDoc(doc(db, "users", OWNER, "goals", DAILY_GOAL)));
  });

  test("denies a hard delete", async () => {
    const db = dbFor(OWNER);
    const ref = doc(db, "users", OWNER, "goals", DELETE_TEST_GOAL);

    await assertSucceeds(setDoc(ref, goalData()));
    await assertFails(deleteDoc(ref));
  });
});
