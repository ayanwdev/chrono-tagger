import { FirebaseError } from "firebase/app";
import {
  Timestamp,
  collection,
  deleteField,
  doc,
  getDoc,
  getDocs,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  type DocumentData,
  type DocumentSnapshot,
  type Unsubscribe,
} from "firebase/firestore";
import { db } from "@/lib/firebase";
import { GOAL_LIMITS, type GoalPeriod } from "@/lib/goal-utils";
import { isId, newId } from "@/lib/id";
import { createBookManager } from "@/lib/managers/book";
import { createCategoryManager } from "@/lib/managers/category";
import { createTagManager } from "@/lib/managers/tag";

export type Goal = {
  id: string;
  period: GoalPeriod;
  name?: string;
  targetSec: number;
  tagIds: string[];
  categoryIds: string[];
  bookIds: string[];
  streakTargetDays?: number;
  createdAt: Date;
  modifiedAt: Date;
  deletedAt: Date | null;
};

export type GoalInput = {
  period: "daily" | "weekly" | "monthly";
  targetSec: number;
  name?: string;
  tagIds?: string[];
  categoryIds?: string[];
  bookIds?: string[];
};

export type PrimaryGoalInput = {
  targetSec: number;
  name?: string | null;
  streakTargetDays?: number | null;
};

export type GoalPatch = {
  period?: "daily" | "weekly" | "monthly";
  targetSec?: number;
  name?: string | null;
  tagIds?: string[];
  categoryIds?: string[];
  bookIds?: string[];
};

export type GoalErrorCode =
  | "validation"
  | "not-found"
  | "item-not-found"
  | "duplicate-goal"
  | "goal-limit"
  | "permission-denied"
  | "network"
  | "unknown";

export type GoalErrorField =
  | "period"
  | "targetSec"
  | "name"
  | "tagIds"
  | "categoryIds"
  | "bookIds"
  | "streakTargetDays";

export class GoalError extends Error {
  constructor(
    public code: GoalErrorCode,
    message: string,
    public field?: GoalErrorField,
  ) {
    super(message);
    this.name = "GoalError";
  }
}

export type GoalManager = {
  createGoal: (input: GoalInput) => Promise<Goal>;
  setPrimaryGoal: (input: PrimaryGoalInput) => Promise<Goal>;
  updateGoal: (id: string, patch: GoalPatch) => Promise<Goal>;
  deleteGoal: (id: string) => Promise<void>;
  getGoal: (id: string) => Promise<Goal | null>;
  getPrimaryGoal: () => Promise<Goal | null>;
  listGoals: () => Promise<Goal[]>;
  subscribeGoals: (
    onChange: (goals: Goal[]) => void,
    onError: (error: GoalError) => void,
  ) => Unsubscribe;
};

type FilterField = "tagIds" | "categoryIds" | "bookIds";
type FilterType = "tag" | "book" | "category";

type GoalState = {
  period: GoalPeriod;
  name?: string;
  targetSec: number;
  tagIds: string[];
  categoryIds: string[];
  bookIds: string[];
  streakTargetDays?: number;
};

const FILTERS: Record<
  FilterField,
  { type: FilterType; label: string; plural: string }
> = {
  tagIds: { type: "tag", label: "Tag", plural: "tags" },
  categoryIds: { type: "category", label: "Category", plural: "categories" },
  bookIds: { type: "book", label: "Book", plural: "books" },
};

const PERIOD_ORDER: Record<GoalPeriod, number> = {
  primary: 0,
  daily: 1,
  weekly: 2,
  monthly: 3,
};

function mapFirebaseError(err: unknown): GoalError {
  if (err instanceof GoalError) return err;

  if (err instanceof FirebaseError) {
    switch (err.code) {
      case "permission-denied":
        return new GoalError(
          "permission-denied",
          "You do not have permission to perform this action.",
        );
      case "unavailable":
      case "deadline-exceeded":
        return new GoalError(
          "network",
          "Network error. Check your connection and try again.",
        );
      case "not-found":
        return new GoalError("not-found", "Goal not found.");
    }
  }

  return new GoalError("unknown", "Something went wrong. Please try again.");
}

function toDate(value: unknown): Date {
  return value instanceof Timestamp ? value.toDate() : new Date(0);
}

function toOptionalDate(value: unknown): Date | null {
  return value instanceof Timestamp ? value.toDate() : null;
}

function toStringArray(value: unknown): string[] {
  return Array.isArray(value)
    ? value.filter((item): item is string => typeof item === "string")
    : [];
}

function toGoal(snapshot: DocumentSnapshot): Goal {
  const data = snapshot.data() ?? {};
  const goal: Goal = {
    id: snapshot.id,
    period: data.period as GoalPeriod,
    targetSec: typeof data.targetSec === "number" ? data.targetSec : 0,
    tagIds: toStringArray(data.tagIds),
    categoryIds: toStringArray(data.categoryIds),
    bookIds: toStringArray(data.bookIds),
    createdAt: toDate(data.createdAt),
    modifiedAt: toDate(data.modifiedAt),
    deletedAt: toOptionalDate(data.deletedAt),
  };

  if (typeof data.name === "string" && data.name.length > 0) {
    goal.name = data.name;
  }

  if (typeof data.streakTargetDays === "number") {
    goal.streakTargetDays = data.streakTargetDays;
  }

  return goal;
}

function isDeleted(data: DocumentData): boolean {
  return data.deletedAt !== null && data.deletedAt !== undefined;
}

function normalizePeriod(value: unknown): "daily" | "weekly" | "monthly" {
  if (value === "daily" || value === "weekly" || value === "monthly") {
    return value;
  }

  throw new GoalError(
    "validation",
    "Period must be daily, weekly or monthly.",
    "period",
  );
}

function normalizeTargetSec(value: unknown, period: GoalPeriod): number {
  if (
    typeof value !== "number" ||
    !Number.isInteger(value) ||
    value < GOAL_LIMITS.minTargetSec
  ) {
    throw new GoalError(
      "validation",
      `Target must be at least ${GOAL_LIMITS.minTargetSec} seconds.`,
      "targetSec",
    );
  }

  if (value > GOAL_LIMITS.maxTargetSec[period]) {
    throw new GoalError(
      "validation",
      `Target cannot be longer than ${GOAL_LIMITS.maxTargetSec[period]} seconds.`,
      "targetSec",
    );
  }

  return value;
}

function normalizeName(value: unknown): string | undefined {
  if (value === undefined || value === null) {
    return undefined;
  }

  if (typeof value !== "string") {
    throw new GoalError("validation", "Name is invalid.", "name");
  }

  const trimmed = value.trim();

  if (trimmed.length === 0) {
    return undefined;
  }

  if (trimmed.length > GOAL_LIMITS.nameMax) {
    throw new GoalError(
      "validation",
      `Name cannot be longer than ${GOAL_LIMITS.nameMax} characters.`,
      "name",
    );
  }

  return trimmed;
}

function normalizeStreakTargetDays(value: unknown): number | undefined {
  if (value === undefined || value === null) {
    return undefined;
  }

  if (
    typeof value !== "number" ||
    !Number.isInteger(value) ||
    value < 1 ||
    value > GOAL_LIMITS.maxStreakDays
  ) {
    throw new GoalError(
      "validation",
      `Streak target must be between 1 and ${GOAL_LIMITS.maxStreakDays} days.`,
      "streakTargetDays",
    );
  }

  return value;
}

function normalizeFilterIds(value: unknown, field: FilterField): string[] {
  if (value === undefined) {
    return [];
  }

  const spec = FILTERS[field];

  if (!Array.isArray(value)) {
    throw new GoalError("validation", "Selection is invalid.", field);
  }

  if (value.length > GOAL_LIMITS.filterMax) {
    throw new GoalError(
      "validation",
      `You can select at most ${GOAL_LIMITS.filterMax} ${spec.plural}.`,
      field,
    );
  }

  const seen = new Set<string>();
  const ids: string[] = [];

  for (const id of value) {
    if (typeof id !== "string" || !isId(spec.type, id)) {
      throw new GoalError("validation", "Selection is invalid.", field);
    }

    if (seen.has(id)) {
      throw new GoalError(
        "validation",
        "Selection contains duplicate items.",
        field,
      );
    }

    seen.add(id);
    ids.push(id);
  }

  return ids;
}

function hasAnyFilter(state: GoalState): boolean {
  return (
    state.tagIds.length > 0 ||
    state.categoryIds.length > 0 ||
    state.bookIds.length > 0
  );
}

function validateState(state: GoalState): void {
  normalizeTargetSec(state.targetSec, state.period);

  if (state.period === "primary") {
    if (
      state.tagIds.length ||
      state.categoryIds.length ||
      state.bookIds.length
    ) {
      throw new GoalError(
        "validation",
        "The primary goal cannot have filters.",
      );
    }

    return;
  }

  if (!hasAnyFilter(state)) {
    throw new GoalError(
      "validation",
      "A goal needs at least one tag, category or book.",
    );
  }
}

function sameIdSet(a: string[], b: string[]): boolean {
  if (a.length !== b.length) return false;

  const set = new Set(a);

  return b.every((id) => set.has(id));
}

function sameFilters(
  a: Pick<GoalState, FilterField>,
  b: Pick<GoalState, FilterField>,
): boolean {
  return (
    sameIdSet(a.tagIds, b.tagIds) &&
    sameIdSet(a.categoryIds, b.categoryIds) &&
    sameIdSet(a.bookIds, b.bookIds)
  );
}

function isDuplicateGoal(
  goals: Goal[],
  candidate: Pick<GoalState, "period" | FilterField>,
  excludeId?: string,
): boolean {
  return goals.some(
    (goal) =>
      goal.id !== excludeId &&
      goal.period === candidate.period &&
      sameFilters(goal, candidate),
  );
}

function sortGoals(goals: Goal[]): Goal[] {
  return [...goals].sort((a, b) => {
    const periodDiff = PERIOD_ORDER[a.period] - PERIOD_ORDER[b.period];

    if (periodDiff !== 0) return periodDiff;

    const createdDiff = a.createdAt.getTime() - b.createdAt.getTime();

    if (createdDiff !== 0) return createdDiff;

    return a.id.localeCompare(b.id);
  });
}

function goalWriteData(state: GoalState): DocumentData {
  const data: DocumentData = {
    period: state.period,
    targetSec: state.targetSec,
    tagIds: state.tagIds,
    categoryIds: state.categoryIds,
    bookIds: state.bookIds,
  };

  if (state.name !== undefined) {
    data.name = state.name;
  }

  if (state.streakTargetDays !== undefined) {
    data.streakTargetDays = state.streakTargetDays;
  }

  return data;
}

export function createGoalManager(uid: string): GoalManager {
  const ownerId = typeof uid === "string" ? uid.trim() : "";

  if (!ownerId) {
    throw new GoalError("validation", "User id is required.");
  }

  const goalsRef = collection(db, "users", ownerId, "goals");
  const tagManager = createTagManager(ownerId);
  const bookManager = createBookManager(ownerId);
  const categoryManager = createCategoryManager(ownerId);

  const assertItemsExist = async (
    field: FilterField,
    ids: string[],
  ): Promise<void> => {
    if (ids.length === 0) return;

    const spec = FILTERS[field];
    const results = await Promise.all(
      ids.map((id) => {
        if (field === "tagIds") return tagManager.getTag(id);
        if (field === "bookIds") return bookManager.getBook(id);

        return categoryManager.getCategory(id);
      }),
    );

    if (results.some((item) => item === null)) {
      throw new GoalError("item-not-found", `${spec.label} not found.`, field);
    }
  };

  const assertNewItemsExist = async (
    field: FilterField,
    nextIds: string[],
    previousIds: string[] = [],
  ): Promise<void> => {
    const previous = new Set(previousIds);
    const added = nextIds.filter((id) => !previous.has(id));

    await assertItemsExist(field, added);
  };

  const listGoals = async (): Promise<Goal[]> => {
    try {
      const snapshot = await getDocs(
        query(goalsRef, where("deletedAt", "==", null)),
      );

      return sortGoals(snapshot.docs.map(toGoal));
    } catch (err) {
      throw mapFirebaseError(err);
    }
  };

  const getGoal = async (id: string): Promise<Goal | null> => {
    try {
      const snapshot = await getDoc(doc(goalsRef, id));

      if (!snapshot.exists() || isDeleted(snapshot.data()!)) return null;

      return toGoal(snapshot);
    } catch (err) {
      throw mapFirebaseError(err);
    }
  };

  const getPrimaryGoal = (): Promise<Goal | null> => getGoal("primary");

  const createGoal = async (input: GoalInput): Promise<Goal> => {
    const period = normalizePeriod(input?.period);
    const state: GoalState = {
      period,
      targetSec: normalizeTargetSec(input?.targetSec, period),
      tagIds: normalizeFilterIds(input?.tagIds, "tagIds"),
      categoryIds: normalizeFilterIds(input?.categoryIds, "categoryIds"),
      bookIds: normalizeFilterIds(input?.bookIds, "bookIds"),
    };
    const name = normalizeName(input?.name);

    if (name !== undefined) {
      state.name = name;
    }

    validateState(state);

    try {
      const goals = await listGoals();
      const customGoals = goals.filter((goal) => goal.id !== "primary");

      if (customGoals.length >= GOAL_LIMITS.maxGoals) {
        throw new GoalError(
          "goal-limit",
          `You can have at most ${GOAL_LIMITS.maxGoals} goals.`,
        );
      }

      if (isDuplicateGoal(customGoals, state)) {
        throw new GoalError(
          "duplicate-goal",
          "A goal with these filters already exists.",
        );
      }

      await Promise.all([
        assertItemsExist("tagIds", state.tagIds),
        assertItemsExist("categoryIds", state.categoryIds),
        assertItemsExist("bookIds", state.bookIds),
      ]);

      const id = newId("goal");
      const now = new Date();

      await setDoc(doc(goalsRef, id), {
        ...goalWriteData(state),
        createdAt: serverTimestamp(),
        modifiedAt: serverTimestamp(),
        deletedAt: null,
      });

      return {
        id,
        ...state,
        createdAt: now,
        modifiedAt: now,
        deletedAt: null,
      };
    } catch (err) {
      throw mapFirebaseError(err);
    }
  };

  const setPrimaryGoal = async (input: PrimaryGoalInput): Promise<Goal> => {
    const targetSec = normalizeTargetSec(input?.targetSec, "primary");
    const hasName = input?.name !== undefined;
    const hasStreakTargetDays = input?.streakTargetDays !== undefined;
    const name = hasName ? normalizeName(input.name) : undefined;
    const streakTargetDays = hasStreakTargetDays
      ? normalizeStreakTargetDays(input.streakTargetDays)
      : undefined;
    const state: GoalState = {
      period: "primary",
      targetSec,
      tagIds: [],
      categoryIds: [],
      bookIds: [],
    };

    if (name !== undefined) state.name = name;
    if (streakTargetDays !== undefined) {
      state.streakTargetDays = streakTargetDays;
    }

    validateState(state);

    try {
      const goalRef = doc(goalsRef, "primary");
      const snapshot = await getDoc(goalRef);
      const now = new Date();

      if (!snapshot.exists()) {
        await setDoc(goalRef, {
          ...goalWriteData(state),
          createdAt: serverTimestamp(),
          modifiedAt: serverTimestamp(),
          deletedAt: null,
        });

        return {
          id: "primary",
          ...state,
          createdAt: now,
          modifiedAt: now,
          deletedAt: null,
        };
      }

      const existing = toGoal(snapshot);
      const update: DocumentData = {
        period: "primary",
        targetSec,
        tagIds: [],
        categoryIds: [],
        bookIds: [],
        deletedAt: null,
        modifiedAt: serverTimestamp(),
      };

      if (hasName) {
        update.name = name === undefined ? deleteField() : name;
      }

      if (hasStreakTargetDays) {
        update.streakTargetDays =
          streakTargetDays === undefined ? deleteField() : streakTargetDays;
      }

      await updateDoc(goalRef, update);

      const updated: Goal = {
        ...existing,
        period: "primary",
        targetSec,
        tagIds: [],
        categoryIds: [],
        bookIds: [],
        modifiedAt: now,
        deletedAt: null,
      };

      if (hasName) {
        if (name === undefined) {
          delete updated.name;
        } else {
          updated.name = name;
        }
      }

      if (hasStreakTargetDays) {
        if (streakTargetDays === undefined) {
          delete updated.streakTargetDays;
        } else {
          updated.streakTargetDays = streakTargetDays;
        }
      }

      return updated;
    } catch (err) {
      throw mapFirebaseError(err);
    }
  };

  const updateGoal = async (id: string, patch: GoalPatch): Promise<Goal> => {
    if (id === "primary") {
      throw new GoalError(
        "validation",
        "Use setPrimaryGoal to update the primary goal.",
      );
    }

    try {
      const goalRef = doc(goalsRef, id);
      const snapshot = await getDoc(goalRef);

      if (!snapshot.exists() || isDeleted(snapshot.data()!)) {
        throw new GoalError("not-found", "Goal not found.");
      }

      const existing = toGoal(snapshot);
      const period =
        patch.period === undefined
          ? existing.period
          : normalizePeriod(patch.period);
      const targetSec =
        patch.targetSec === undefined
          ? existing.targetSec
          : normalizeTargetSec(patch.targetSec, period);
      const name =
        patch.name === undefined ? existing.name : normalizeName(patch.name);
      const tagIds =
        patch.tagIds === undefined
          ? existing.tagIds
          : normalizeFilterIds(patch.tagIds, "tagIds");
      const categoryIds =
        patch.categoryIds === undefined
          ? existing.categoryIds
          : normalizeFilterIds(patch.categoryIds, "categoryIds");
      const bookIds =
        patch.bookIds === undefined
          ? existing.bookIds
          : normalizeFilterIds(patch.bookIds, "bookIds");
      const next: GoalState = {
        period,
        targetSec,
        tagIds,
        categoryIds,
        bookIds,
      };

      if (name !== undefined) next.name = name;

      validateState(next);

      const periodChanged = period !== existing.period;
      const filtersChanged = !sameFilters(next, existing);
      const nameChanged = name !== existing.name;
      const targetChanged = targetSec !== existing.targetSec;

      if (!periodChanged && !filtersChanged && !nameChanged && !targetChanged) {
        return existing;
      }

      if (periodChanged || filtersChanged) {
        const goals = await listGoals();
        const customGoals = goals.filter((goal) => goal.id !== "primary");

        if (isDuplicateGoal(customGoals, next, id)) {
          throw new GoalError(
            "duplicate-goal",
            "A goal with these filters already exists.",
          );
        }
      }

      await Promise.all([
        assertNewItemsExist("tagIds", tagIds, existing.tagIds),
        assertNewItemsExist("categoryIds", categoryIds, existing.categoryIds),
        assertNewItemsExist("bookIds", bookIds, existing.bookIds),
      ]);

      const now = new Date();

      await updateDoc(goalRef, {
        period,
        targetSec,
        tagIds,
        categoryIds,
        bookIds,
        name: name === undefined ? deleteField() : name,
        modifiedAt: serverTimestamp(),
      });

      const updated: Goal = {
        ...existing,
        period,
        targetSec,
        tagIds,
        categoryIds,
        bookIds,
        modifiedAt: now,
      };

      if (name === undefined) {
        delete updated.name;
      } else {
        updated.name = name;
      }

      return updated;
    } catch (err) {
      throw mapFirebaseError(err);
    }
  };

  const deleteGoal = async (id: string): Promise<void> => {
    try {
      const goalRef = doc(goalsRef, id);
      const snapshot = await getDoc(goalRef);

      if (!snapshot.exists() || isDeleted(snapshot.data()!)) {
        throw new GoalError("not-found", "Goal not found.");
      }

      await updateDoc(goalRef, {
        deletedAt: serverTimestamp(),
        modifiedAt: serverTimestamp(),
      });
    } catch (err) {
      throw mapFirebaseError(err);
    }
  };

  const subscribeGoals = (
    onChange: (goals: Goal[]) => void,
    onError: (error: GoalError) => void,
  ): Unsubscribe => {
    return onSnapshot(
      query(goalsRef, where("deletedAt", "==", null)),
      (snapshot) => {
        onChange(sortGoals(snapshot.docs.map(toGoal)));
      },
      (err) => {
        onError(mapFirebaseError(err));
      },
    );
  };

  return {
    createGoal,
    setPrimaryGoal,
    updateGoal,
    deleteGoal,
    getGoal,
    getPrimaryGoal,
    listGoals,
    subscribeGoals,
  };
}

/**
 * Security Rules requirements (`users/{uid}/goals/{id}`):
 * - Read/create/update are owner-only; hard delete is denied.
 * - `period`, `targetSec`, the three filter arrays, `createdAt`, `modifiedAt`
 *   and `deletedAt` are required. `name` and `streakTargetDays` are optional.
 * - `primary` is only valid at id `primary`, with `period: "primary"`, empty
 *   filters and an optional `streakTargetDays` in 1..365.
 * - Other goals need a `GOAL_` id, a daily/weekly/monthly period, at least one
 *   filter and no `streakTargetDays`.
 * - `targetSec` is 60..86,400 (weekly 604,800, monthly 2,678,400), filters use
 *   `idsOk` with max 2, `modifiedAt == request.time`, and `createdAt` is
 *   unchanged on update.
 * - Rules cannot count documents, so the 20-goal cap and duplicate detection
 *   live only in this manager.
 *
 * Indexes: unchanged. No new indexes are needed.
 */
