import { afterAll, beforeAll, describe, expect, mock, test } from "bun:test";
import {
  initializeTestEnvironment,
  type RulesTestEnvironment,
} from "@firebase/rules-unit-testing";
import { Timestamp, doc, getDoc, setDoc } from "@firebase/firestore";
import type { createSessionManager } from "@/lib/managers/session";

const OWNER = "manager-user";
const PROJECT_A = "PRJ_aaaaaaaaaaaaaaaaaaaa";
const PROJECT_B = "PRJ_bbbbbbbbbbbbbbbbbbbb";
const TAG_A = "TAG_aaaaaaaaaaaaaaaaaaaa";
const CATEGORY_A = "CAT_aaaaaaaaaaaaaaaaaaaa";

let testEnv: RulesTestEnvironment;
let manager: ReturnType<typeof createSessionManager>;
type TestFirestore = ReturnType<
  ReturnType<RulesTestEnvironment["unauthenticatedContext"]>["firestore"]
>;

let adminDb: TestFirestore;

async function seedBaseDocs(): Promise<void> {
  await setDoc(doc(adminDb, "users", OWNER, "projects", PROJECT_A), {
    name: "Project A",
    spentSec: 0,
    deadline: "2026-12-31",
    complete: false,
    completedAt: null,
    lastUsedAt: null,
    createdAt: Timestamp.now(),
    modifiedAt: Timestamp.now(),
    deletedAt: null,
  });
  await setDoc(doc(adminDb, "users", OWNER, "projects", PROJECT_B), {
    name: "Project B",
    spentSec: 0,
    deadline: "2026-12-31",
    complete: false,
    completedAt: null,
    lastUsedAt: null,
    createdAt: Timestamp.now(),
    modifiedAt: Timestamp.now(),
    deletedAt: null,
  });
  await setDoc(doc(adminDb, "users", OWNER, "tags", TAG_A), {
    name: "Tag A",
    nameLower: "tag a",
    categoryId: CATEGORY_A,
    billable: true,
    billingRate: 100,
    lastUsedAt: null,
    createdAt: Timestamp.now(),
    modifiedAt: Timestamp.now(),
    deletedAt: null,
  });
}

async function projectSpentSec(id: string): Promise<number> {
  const snapshot = await getDoc(doc(adminDb, "users", OWNER, "projects", id));

  return snapshot.data()?.spentSec ?? 0;
}

beforeAll(async () => {
  testEnv = await initializeTestEnvironment({
    projectId: "chrono-tagger-manager-test",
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

  await seedBaseDocs();

  mock.module("@/lib/firebase", () => ({ db: adminDb }));

  const managerModule = await import("@/lib/managers/session");
  manager = managerModule.createSessionManager(OWNER, "UTC");
});

afterAll(async () => {
  await testEnv?.cleanup();
});

describe("session manager flows", () => {
  test("create, update, delete, restore and list", async () => {
    const endedAt = new Date(Date.now() - 60_000);
    const startedAt = new Date(endedAt.getTime() - 60_000);

    const created = await manager.createSession({
      startedAt,
      endedAt,
      tagIds: [TAG_A],
      projectIds: [PROJECT_A, PROJECT_B],
    });

    expect(created.durationSec).toBe(60);
    expect(created.counted).toBe(true);
    expect(created.categoryIds).toEqual([CATEGORY_A]);
    expect(created.billingRateSnapshot).toBe(100);
    expect(await projectSpentSec(PROJECT_A)).toBe(60);
    expect(await projectSpentSec(PROJECT_B)).toBe(60);

    const withoutB = await manager.updateSession(created.id, {
      projectIds: [PROJECT_A],
    });

    expect(withoutB.projectIds).toEqual([PROJECT_A]);
    expect(await projectSpentSec(PROJECT_A)).toBe(60);
    expect(await projectSpentSec(PROJECT_B)).toBe(0);

    const longer = await manager.updateSession(created.id, {
      endedAt: new Date(endedAt.getTime() + 60_000),
    });

    expect(longer.durationSec).toBe(120);
    expect(await projectSpentSec(PROJECT_A)).toBe(120);

    const belowThreshold = await manager.updateSession(created.id, {
      startedAt: new Date(endedAt.getTime() + 60_000 - 59_000),
    });

    expect(belowThreshold.durationSec).toBe(59);
    expect(belowThreshold.counted).toBe(false);
    expect(await projectSpentSec(PROJECT_A)).toBe(0);

    const countedAgain = await manager.updateSession(created.id, {
      startedAt,
    });

    expect(countedAgain.counted).toBe(true);
    expect(await projectSpentSec(PROJECT_A)).toBe(120);

    const listed = await manager.listSessions({ projectId: PROJECT_A });
    expect(listed.sessions.map((session) => session.id)).toEqual([created.id]);
    expect(listed.nextCursor).toBeNull();

    const countedOnly = await manager.listSessions({ countedOnly: true });
    expect(countedOnly.sessions.map((session) => session.id)).toEqual([
      created.id,
    ]);

    const ranged = await manager.listSessions({
      from: new Date(startedAt.getTime() - 1),
      to: new Date(endedAt.getTime() + 61_000),
    });
    expect(ranged.sessions).toHaveLength(1);

    await manager.deleteSession(created.id);
    expect(await projectSpentSec(PROJECT_A)).toBe(0);
    expect(await manager.getSession(created.id)).toBeNull();

    const deleted = await manager.getSession(created.id, {
      includeDeleted: true,
    });
    expect(deleted?.deletedAt).not.toBeNull();

    const restored = await manager.restoreSession(created.id);
    expect(restored.deletedAt).toBeNull();
    expect(await projectSpentSec(PROJECT_A)).toBe(120);

    const byCategory = await manager.listSessions({ categoryId: CATEGORY_A });
    expect(byCategory.sessions).toHaveLength(1);
  });

  test("snapshots categories again when tags change", async () => {
    const endedAt = new Date(Date.now() - 30_000);
    const startedAt = new Date(endedAt.getTime() - 61_000);

    const created = await manager.createSession({
      startedAt,
      endedAt,
      note: "  hello  ",
    });

    expect(created.note).toBe("hello");
    expect(created.categoryIds).toEqual([]);

    const tagged = await manager.updateSession(created.id, {
      tagIds: [TAG_A],
    });

    expect(tagged.categoryIds).toEqual([CATEGORY_A]);

    const cleared = await manager.updateSession(created.id, { note: null });
    expect(cleared.note).toBeUndefined();

    const deleted = await manager.deleteSession(created.id);
    expect(deleted).toBeUndefined();

    const sessions = await manager.listSessionsInRange({});
    expect(sessions.truncated).toBe(false);
    expect(sessions.sessions.length).toBeGreaterThanOrEqual(1);
  });
});
