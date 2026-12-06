import { readFileSync } from "node:fs";
import { afterAll, beforeAll, describe, test } from "bun:test";
import {
  assertFails,
  assertSucceeds,
  initializeTestEnvironment,
  type RulesTestEnvironment,
} from "@firebase/rules-unit-testing";
import {
  Timestamp,
  deleteDoc,
  doc,
  getDoc,
  serverTimestamp,
  setDoc,
  updateDoc,
} from "firebase/firestore";

const OWNER = "user-a";
const OTHER = "user-b";
const PROJECT_A = "PRJ_aaaaaaaaaaaaaaaaaaaa";
const PROJECT_B = "PRJ_bbbbbbbbbbbbbbbbbbbb";
const TAG_A = "TAG_aaaaaaaaaaaaaaaaaaaa";
const BOOK_A = "BOOK_aaaaaaaaaaaaaaaaaaaa";

let testEnv: RulesTestEnvironment;

function dbFor(uid: string) {
  return testEnv.authenticatedContext(uid).firestore();
}

function sessionData(overrides: Record<string, unknown> = {}) {
  const endedAt = Timestamp.fromMillis(Date.now() - 1_000);
  const startedAt = Timestamp.fromMillis(endedAt.toMillis() - 60_000);

  return {
    startedAt,
    endedAt,
    pauses: [],
    pausedSec: 0,
    durationSec: 60,
    counted: true,
    day: "2026-03-10",
    tagIds: [],
    categoryIds: [],
    bookIds: [],
    projectIds: [],
    createdAt: serverTimestamp(),
    modifiedAt: serverTimestamp(),
    deletedAt: null,
    ...overrides,
  };
}

async function seedProject(id: string, spentSec = 0): Promise<void> {
  await testEnv.withSecurityRulesDisabled(async (context) => {
    await setDoc(doc(context.firestore(), "users", OWNER, "projects", id), {
      name: "Project",
      spentSec,
      deadline: "2026-12-31",
      complete: false,
      completedAt: null,
      lastUsedAt: null,
      createdAt: Timestamp.now(),
      modifiedAt: Timestamp.now(),
      deletedAt: null,
    });
  });
}

async function seedTag(id: string): Promise<void> {
  await testEnv.withSecurityRulesDisabled(async (context) => {
    await setDoc(doc(context.firestore(), "users", OWNER, "tags", id), {
      name: "Tag",
      nameLower: "tag",
      billable: false,
      lastUsedAt: null,
      createdAt: Timestamp.now(),
      modifiedAt: Timestamp.now(),
      deletedAt: null,
    });
  });
}

async function seedBook(id: string): Promise<void> {
  await testEnv.withSecurityRulesDisabled(async (context) => {
    await setDoc(doc(context.firestore(), "users", OWNER, "books", id), {
      name: "Book",
      authors: ["Author"],
      lastUsedAt: null,
      createdAt: Timestamp.now(),
      modifiedAt: Timestamp.now(),
      deletedAt: null,
    });
  });
}

beforeAll(async () => {
  testEnv = await initializeTestEnvironment({
    projectId: "chrono-tagger-rules-test",
    firestore: {
      host: "127.0.0.1",
      port: 8080,
      rules: readFileSync("firestore.rules", "utf8"),
    },
  });

  await seedProject(PROJECT_A);
  await seedProject(PROJECT_B);
  await seedProject(PROJECT_A, 1_000);
  await seedTag(TAG_A);
  await seedBook(BOOK_A);
});

afterAll(async () => {
  await testEnv?.cleanup();
});

describe("sessions", () => {
  test("allows a valid session", async () => {
    const db = dbFor(OWNER);

    await assertSucceeds(
      setDoc(doc(db, "users", OWNER, "sessions", "valid"), sessionData()),
    );
  });

  test("allows two projects", async () => {
    const db = dbFor(OWNER);

    await assertSucceeds(
      setDoc(
        doc(db, "users", OWNER, "sessions", "two-projects"),
        sessionData({ projectIds: [PROJECT_A, PROJECT_B] }),
      ),
    );
  });

  test("denies a session without day", async () => {
    const db = dbFor(OWNER);
    const data = sessionData();
    delete (data as Record<string, unknown>).day;

    await assertFails(
      setDoc(doc(db, "users", OWNER, "sessions", "no-day"), data),
    );
  });

  test("denies a malformed day", async () => {
    const db = dbFor(OWNER);

    await assertFails(
      setDoc(
        doc(db, "users", OWNER, "sessions", "bad-day"),
        sessionData({ day: "10/03/2026" }),
      ),
    );
  });

  test("allows a soft delete and restore", async () => {
    const db = dbFor(OWNER);
    const ref = doc(db, "users", OWNER, "sessions", "delete-me");

    await assertSucceeds(setDoc(ref, sessionData()));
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

  test("denies another user's data", async () => {
    const db = dbFor(OTHER);

    await assertFails(
      setDoc(doc(db, "users", OWNER, "sessions", "nope"), sessionData()),
    );
    await assertFails(getDoc(doc(db, "users", OWNER, "sessions", "valid")));
  });

  test("denies more than two tags", async () => {
    const db = dbFor(OWNER);

    await assertFails(
      setDoc(
        doc(db, "users", OWNER, "sessions", "three-tags"),
        sessionData({
          tagIds: [
            TAG_A,
            "TAG_bbbbbbbbbbbbbbbbbbbb",
            "TAG_cccccccccccccccccccc",
          ],
        }),
      ),
    );
  });

  test("denies more than four books", async () => {
    const db = dbFor(OWNER);

    await assertFails(
      setDoc(
        doc(db, "users", OWNER, "sessions", "five-books"),
        sessionData({
          bookIds: [
            BOOK_A,
            "BOOK_bbbbbbbbbbbbbbbbbbbb",
            "BOOK_cccccccccccccccccccc",
            "BOOK_dddddddddddddddddddd",
            "BOOK_eeeeeeeeeeeeeeeeeeee",
          ],
        }),
      ),
    );
  });

  test("denies more than two projects", async () => {
    const db = dbFor(OWNER);

    await assertFails(
      setDoc(
        doc(db, "users", OWNER, "sessions", "three-projects"),
        sessionData({
          projectIds: [PROJECT_A, PROJECT_B, "PRJ_cccccccccccccccccccc"],
        }),
      ),
    );
  });

  test("denies wrong id prefixes", async () => {
    const db = dbFor(OWNER);

    await assertFails(
      setDoc(
        doc(db, "users", OWNER, "sessions", "wrong-prefix"),
        sessionData({ projectIds: [TAG_A] }),
      ),
    );
  });

  test("denies duplicate ids", async () => {
    const db = dbFor(OWNER);

    await assertFails(
      setDoc(
        doc(db, "users", OWNER, "sessions", "duplicates"),
        sessionData({ projectIds: [PROJECT_A, PROJECT_A] }),
      ),
    );
  });

  test("denies counted that does not match duration", async () => {
    const db = dbFor(OWNER);

    await assertFails(
      setDoc(
        doc(db, "users", OWNER, "sessions", "bad-counted"),
        sessionData({ durationSec: 60, counted: false }),
      ),
    );
  });

  test("denies a duration mismatch above two seconds", async () => {
    const db = dbFor(OWNER);

    await assertFails(
      setDoc(
        doc(db, "users", OWNER, "sessions", "bad-duration"),
        sessionData({ durationSec: 50, pausedSec: 0 }),
      ),
    );
  });

  test("denies an endedAt in the future", async () => {
    const db = dbFor(OWNER);
    const endedAt = Timestamp.fromMillis(Date.now() + 10 * 60_000);

    await assertFails(
      setDoc(
        doc(db, "users", OWNER, "sessions", "future"),
        sessionData({
          startedAt: Timestamp.fromMillis(endedAt.toMillis() - 60_000),
          endedAt,
        }),
      ),
    );
  });

  test("denies a span over 24 hours", async () => {
    const db = dbFor(OWNER);
    const endedAt = Timestamp.fromMillis(Date.now() - 1_000);
    const startedAt = Timestamp.fromMillis(endedAt.toMillis() - 90_000_000);

    await assertFails(
      setDoc(
        doc(db, "users", OWNER, "sessions", "too-long"),
        sessionData({
          startedAt,
          endedAt,
          durationSec: 86_400,
          pausedSec: 3_600,
        }),
      ),
    );
  });

  test("denies the old projectId field", async () => {
    const db = dbFor(OWNER);

    await assertFails(
      setDoc(
        doc(db, "users", OWNER, "sessions", "old-project"),
        sessionData({ projectId: PROJECT_A }),
      ),
    );
  });

  test("denies a hard delete", async () => {
    const db = dbFor(OWNER);

    await assertFails(deleteDoc(doc(db, "users", OWNER, "sessions", "valid")));
  });
});

describe("counter updates", () => {
  test("allows a lastUsedAt-only tag update", async () => {
    const db = dbFor(OWNER);

    await assertSucceeds(
      updateDoc(doc(db, "users", OWNER, "tags", TAG_A), {
        lastUsedAt: Timestamp.now(),
      }),
    );
  });

  test("allows a lastUsedAt-only project update", async () => {
    const db = dbFor(OWNER);

    await assertSucceeds(
      updateDoc(doc(db, "users", OWNER, "projects", PROJECT_A), {
        lastUsedAt: Timestamp.now(),
      }),
    );
  });

  test("allows a negative spentSec delta", async () => {
    const db = dbFor(OWNER);

    await assertSucceeds(
      updateDoc(doc(db, "users", OWNER, "projects", PROJECT_A), {
        spentSec: 900,
      }),
    );
  });

  test("denies spentSec going negative", async () => {
    const db = dbFor(OWNER);

    await assertFails(
      updateDoc(doc(db, "users", OWNER, "projects", PROJECT_A), {
        spentSec: -1,
      }),
    );
  });

  test("denies spentSec jumping more than 86,400", async () => {
    const db = dbFor(OWNER);

    await assertFails(
      updateDoc(doc(db, "users", OWNER, "projects", PROJECT_A), {
        spentSec: 90_000,
      }),
    );
  });
});

describe("activeTimer", () => {
  test("allows projectIds and denies the old projectId", async () => {
    const db = dbFor(OWNER);
    const ref = doc(db, "users", OWNER, "state", "activeTimer");

    await assertSucceeds(
      setDoc(ref, {
        startedAt: Timestamp.now(),
        tagIds: [],
        bookIds: [],
        projectIds: [PROJECT_A, PROJECT_B],
        pauses: [],
      }),
    );

    await assertFails(
      setDoc(ref, {
        startedAt: Timestamp.now(),
        tagIds: [],
        bookIds: [],
        projectId: PROJECT_A,
        pauses: [],
      }),
    );
  });
});
