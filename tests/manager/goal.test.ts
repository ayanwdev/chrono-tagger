import { afterAll, beforeAll, describe, expect, mock, test } from "bun:test";
import {
  initializeTestEnvironment,
  type RulesTestEnvironment,
} from "@firebase/rules-unit-testing";
import { Timestamp, doc, setDoc } from "@firebase/firestore";
import {
  addDaysToKey,
  goalProgress,
  startOfZonedDayKey,
  zonedDayKey,
} from "@/lib/goal-utils";
import type {
  Goal,
  GoalErrorCode,
  GoalErrorField,
  GoalManager,
} from "@/lib/managers/goal";
import type { Session, SessionManager } from "@/lib/managers/session";

const OWNER = "goal-manager-user";
const PRIMARY_OWNER = "goal-primary-user";
const CAP_OWNER = "goal-cap-user";

const TAG_A = "TAG_aaaaaaaaaaaaaaaaaaaa";
const TAG_B = "TAG_bbbbbbbbbbbbbbbbbbbb";
const CAT_A = "CAT_aaaaaaaaaaaaaaaaaaaa";
const CAT_B = "CAT_bbbbbbbbbbbbbbbbbbbb";
const BOOK_A = "BOOK_aaaaaaaaaaaaaaaaaaaa";
const BOOK_B = "BOOK_bbbbbbbbbbbbbbbbbbbb";

let testEnv: RulesTestEnvironment;
let manager: GoalManager;
let primaryManager: GoalManager;
let capManager: GoalManager;
let sessionManager: SessionManager;
let goalModule: typeof import("@/lib/managers/goal");
type TestFirestore = ReturnType<
  ReturnType<RulesTestEnvironment["unauthenticatedContext"]>["firestore"]
>;
let adminDb: TestFirestore;

async function seedItems(uid: string): Promise<void> {
  await setDoc(doc(adminDb, "users", uid, "tags", TAG_A), {
    name: "Maths",
    nameLower: "maths",
    billable: false,
    lastUsedAt: null,
    createdAt: Timestamp.now(),
    modifiedAt: Timestamp.now(),
    deletedAt: null,
  });
  await setDoc(doc(adminDb, "users", uid, "tags", TAG_B), {
    name: "Reading",
    nameLower: "reading",
    billable: false,
    lastUsedAt: null,
    createdAt: Timestamp.now(),
    modifiedAt: Timestamp.now(),
    deletedAt: null,
  });
  await setDoc(doc(adminDb, "users", uid, "categories", CAT_A), {
    name: "Study",
    color: "#112233",
    createdAt: Timestamp.now(),
    modifiedAt: Timestamp.now(),
    deletedAt: null,
  });
  await setDoc(doc(adminDb, "users", uid, "categories", CAT_B), {
    name: "Work",
    color: "#334455",
    createdAt: Timestamp.now(),
    modifiedAt: Timestamp.now(),
    deletedAt: null,
  });
  await setDoc(doc(adminDb, "users", uid, "books", BOOK_A), {
    name: "Book A",
    authors: ["Author"],
    lastUsedAt: null,
    createdAt: Timestamp.now(),
    modifiedAt: Timestamp.now(),
    deletedAt: null,
  });
  await setDoc(doc(adminDb, "users", uid, "books", BOOK_B), {
    name: "Book B",
    authors: ["Author"],
    lastUsedAt: null,
    createdAt: Timestamp.now(),
    modifiedAt: Timestamp.now(),
    deletedAt: null,
  });
}

function firstSnapshot<T>(
  start: (
    onValue: (value: T) => void,
    onError: (error: unknown) => void,
  ) => () => void,
  predicate: (value: T) => boolean = () => true,
): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    let unsubscribe: (() => void) | null = null;
    const timeout = setTimeout(() => {
      unsubscribe?.();
      reject(new Error("Timed out waiting for a snapshot."));
    }, 5_000);

    unsubscribe = start(
      (value) => {
        if (!predicate(value)) return;

        clearTimeout(timeout);
        unsubscribe?.();
        resolve(value);
      },
      (error) => {
        clearTimeout(timeout);
        unsubscribe?.();
        reject(error);
      },
    );
  });
}

async function expectGoalError(
  promise: Promise<unknown>,
  code: GoalErrorCode,
  field?: GoalErrorField,
): Promise<void> {
  let error: unknown;

  try {
    await promise;
  } catch (caught) {
    error = caught;
  }

  expect(error).toBeInstanceOf(goalModule.GoalError);
  expect((error as InstanceType<typeof goalModule.GoalError>).code).toBe(code);

  if (field !== undefined) {
    expect((error as InstanceType<typeof goalModule.GoalError>).field).toBe(
      field,
    );
  }
}

function combos(): Array<{
  tagIds: string[];
  categoryIds: string[];
  bookIds: string[];
}> {
  const result: Array<{
    tagIds: string[];
    categoryIds: string[];
    bookIds: string[];
  }> = [];
  const tags = [[], [TAG_A], [TAG_B]];
  const categories = [[], [CAT_A], [CAT_B]];
  const books = [[], [BOOK_A], [BOOK_B]];

  for (const tagIds of tags) {
    for (const categoryIds of categories) {
      for (const bookIds of books) {
        if (tagIds.length + categoryIds.length + bookIds.length === 0) {
          continue;
        }

        result.push({ tagIds, categoryIds, bookIds });
      }
    }
  }

  return result;
}

beforeAll(async () => {
  testEnv = await initializeTestEnvironment({
    projectId: "chrono-tagger-goal-manager-test",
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

  await Promise.all([
    seedItems(OWNER),
    seedItems(PRIMARY_OWNER),
    seedItems(CAP_OWNER),
  ]);

  mock.module("@/lib/firebase", () => ({ db: adminDb }));

  goalModule = await import("@/lib/managers/goal");
  const sessionModule = await import("@/lib/managers/session");

  manager = goalModule.createGoalManager(OWNER);
  primaryManager = goalModule.createGoalManager(PRIMARY_OWNER);
  capManager = goalModule.createGoalManager(CAP_OWNER);
  sessionManager = sessionModule.createSessionManager(OWNER);
});

afterAll(async () => {
  await testEnv?.cleanup();
});

describe("goal manager flows", () => {
  test("creates, updates and clears optional fields", async () => {
    const created = await manager.createGoal({
      period: "daily",
      targetSec: 3_600,
      name: "  Study  ",
      tagIds: [TAG_A],
    });

    expect(created.name).toBe("Study");
    expect(created.tagIds).toEqual([TAG_A]);
    expect(created.deletedAt).toBeNull();

    const updated = await manager.updateGoal(created.id, {
      targetSec: 7_200,
      name: "Deep study",
      categoryIds: [CAT_A],
    });

    expect(updated.targetSec).toBe(7_200);
    expect(updated.name).toBe("Deep study");
    expect(updated.tagIds).toEqual([TAG_A]);
    expect(updated.categoryIds).toEqual([CAT_A]);

    const cleared = await manager.updateGoal(created.id, { name: null });

    expect(cleared.name).toBeUndefined();
    expect(cleared.targetSec).toBe(7_200);

    const unchanged = await manager.updateGoal(created.id, {
      targetSec: 7_200,
    });

    expect(unchanged.name).toBeUndefined();
    expect(unchanged.targetSec).toBe(7_200);
  });

  test("rejects missing items and invalid filters", async () => {
    await expectGoalError(
      manager.createGoal({
        period: "daily",
        targetSec: 3_600,
        tagIds: ["TAG_zzzzzzzzzzzzzzzzzzzz"],
      }),
      "item-not-found",
      "tagIds",
    );

    await expectGoalError(
      manager.createGoal({
        period: "daily",
        targetSec: 3_600,
      }),
      "validation",
    );
  });

  test("rejects duplicate filter sets ignoring order", async () => {
    await manager.createGoal({
      period: "weekly",
      targetSec: 10_800,
      tagIds: [TAG_A, TAG_B],
    });

    await expectGoalError(
      manager.createGoal({
        period: "weekly",
        targetSec: 14_400,
        tagIds: [TAG_B, TAG_A],
      }),
      "duplicate-goal",
    );
  });

  test("enforces the 20-goal cap", async () => {
    const all = combos();

    for (let index = 0; index < 20; index += 1) {
      const filters = all[index];

      await capManager.createGoal({
        period: "daily",
        targetSec: 3_600,
        ...filters,
      });
    }

    const filters = all[20];

    await expectGoalError(
      capManager.createGoal({
        period: "daily",
        targetSec: 3_600,
        ...filters,
      }),
      "goal-limit",
    );
  });

  test("upserts, updates and revives the primary goal", async () => {
    const created = await primaryManager.setPrimaryGoal({
      targetSec: 21_600,
      name: "Main",
      streakTargetDays: 30,
    });

    expect(created.id).toBe("primary");
    expect(created.period).toBe("primary");
    expect(created.tagIds).toEqual([]);

    const firstRead = await primaryManager.getPrimaryGoal();
    expect(firstRead).not.toBeNull();

    const updated = await primaryManager.setPrimaryGoal({
      targetSec: 28_800,
      streakTargetDays: 60,
    });

    expect(updated.createdAt.getTime()).toBe(firstRead!.createdAt.getTime());
    expect(updated.name).toBe("Main");
    expect(updated.streakTargetDays).toBe(60);

    const cleared = await primaryManager.setPrimaryGoal({
      targetSec: 28_800,
      name: null,
      streakTargetDays: null,
    });

    expect(cleared.name).toBeUndefined();
    expect(cleared.streakTargetDays).toBeUndefined();

    await primaryManager.deleteGoal("primary");
    expect(await primaryManager.getPrimaryGoal()).toBeNull();

    const revived = await primaryManager.setPrimaryGoal({
      targetSec: 28_800,
      streakTargetDays: 60,
    });

    expect(revived.id).toBe("primary");
    expect(revived.deletedAt).toBeNull();
    expect(await primaryManager.getPrimaryGoal()).not.toBeNull();
  });

  test("rejects updates through the primary id", async () => {
    await expectGoalError(
      primaryManager.updateGoal("primary", { targetSec: 3_600 }),
      "validation",
    );
  });

  test("lists and subscribes to goals in order", async () => {
    const goals = await manager.listGoals();
    const periods = goals.map((goal) => goal.period);

    expect(periods[0]).not.toBe("primary");

    const subscribed = await firstSnapshot<Goal[]>((onValue, onError) =>
      manager.subscribeGoals(onValue, onError),
    );

    expect(subscribed.map((goal) => goal.id)).toEqual(
      goals.map((goal) => goal.id),
    );
  });

  test("streams sessions and updates goal progress live", async () => {
    const now = new Date();
    const timezone = "UTC";
    const todayKey = zonedDayKey(now, timezone);
    const from = startOfZonedDayKey(addDaysToKey(todayKey, 0), timezone);
    const goal = await manager.createGoal({
      period: "daily",
      targetSec: 3_600,
      tagIds: [TAG_A],
    });

    const initialSessions = await firstSnapshot<Session[]>((onValue, onError) =>
      sessionManager.subscribeSessions(
        { from, countedOnly: true },
        onValue,
        onError,
      ),
    );
    const before = goalProgress(goal, initialSessions, now, timezone, "mon");

    const endedAt = new Date(Date.now() - 1_000);
    const startedAt = new Date(endedAt.getTime() - 60_000);
    const created = await sessionManager.createSession({
      startedAt,
      endedAt,
      tagIds: [TAG_A],
    });

    const after = await firstSnapshot<Session[]>(
      (onValue, onError) =>
        sessionManager.subscribeSessions(
          { from, countedOnly: true },
          onValue,
          onError,
        ),
      (next) => next.some((session) => session.id === created.id),
    );
    const progress = goalProgress(goal, after, now, timezone, "mon");

    expect(progress.spentSec).toBeGreaterThanOrEqual(
      before.spentSec + created.durationSec,
    );
  });
});
