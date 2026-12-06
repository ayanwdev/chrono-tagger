import { FirebaseError } from "firebase/app";
import {
  Timestamp,
  collection,
  deleteField,
  doc,
  getDoc,
  getDocs,
  increment,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  startAfter,
  where,
  writeBatch,
  type DocumentData,
  type DocumentSnapshot,
  type QueryConstraint,
  type Unsubscribe,
  type WriteBatch,
} from "firebase/firestore";
import { db } from "@/lib/firebase";
import { diffDayContributions, dayContribution } from "@/lib/day-utils";
import { zonedDayKey } from "@/lib/goal-utils";
import { isId, newId } from "@/lib/id";
import { STREAK_DEFAULTS } from "@/lib/streak-utils";
import {
  MAX_NOTE_LENGTH,
  MAX_PAUSES,
  SELECTION_LIMITS,
  checkSessionTimes,
  computeSessionTimes,
  contributionSec,
  diffProjectContributions,
  isCounted,
  normalizePauses,
  pickBillingRate,
  snapshotCategoryIds,
  type Pause,
} from "@/lib/session-utils";
import type { Tag } from "@/lib/managers/tag";

export type Session = {
  id: string;
  startedAt: Date;
  endedAt: Date;
  pauses: Pause[];
  pausedSec: number;
  durationSec: number;
  counted: boolean;
  // Local calendar day of `startedAt` in the timezone at write time. Stored so
  // a timezone change never reassigns an old session.
  day: string;
  tagIds: string[];
  categoryIds: string[];
  bookIds: string[];
  projectIds: string[];
  billingRateSnapshot?: number;
  note?: string;
  createdAt: Date;
  modifiedAt: Date;
  deletedAt: Date | null;
};

export type SessionInput = {
  startedAt: Date;
  endedAt: Date;
  pauses?: Pause[];
  tagIds?: string[];
  bookIds?: string[];
  projectIds?: string[];
  note?: string;
};

export type SessionPatch = Partial<Omit<SessionInput, "note">> & {
  note?: string | null;
};

export type SessionFilters = {
  from?: Date;
  to?: Date;
  countedOnly?: boolean;
  tagId?: string;
  bookId?: string;
  projectId?: string;
  categoryId?: string;
};

export type Cursor = unknown;

export type SessionErrorCode =
  | "validation"
  | "not-found"
  | "item-not-found"
  | "already-deleted"
  | "not-deleted"
  | "permission-denied"
  | "network"
  | "unknown";

export type SessionErrorField =
  | "startedAt"
  | "endedAt"
  | "pauses"
  | "tagIds"
  | "bookIds"
  | "projectIds"
  | "note";

export class SessionError extends Error {
  constructor(
    public code: SessionErrorCode,
    message: string,
    public field?: SessionErrorField,
  ) {
    super(message);
    this.name = "SessionError";
  }
}

export type PreparedSession = {
  session: Session;
  apply: (batch: WriteBatch) => void;
};

export type SessionManager = {
  prepareSessionCreate: (
    input: SessionInput,
    opts?: { lenient?: boolean },
  ) => Promise<PreparedSession>;
  createSession: (input: SessionInput) => Promise<Session>;
  getSession: (
    id: string,
    opts?: { includeDeleted?: boolean },
  ) => Promise<Session | null>;
  updateSession: (id: string, patch: SessionPatch) => Promise<Session>;
  deleteSession: (id: string) => Promise<void>;
  restoreSession: (id: string) => Promise<Session>;
  listSessions: (
    options?: { limit?: number; cursor?: Cursor } & SessionFilters,
  ) => Promise<{ sessions: Session[]; nextCursor: Cursor | null }>;
  listSessionsInRange: (
    filters: SessionFilters,
    opts?: { maxDocs?: number },
  ) => Promise<{ sessions: Session[]; truncated: boolean }>;
  subscribeSessions: (
    filters: { from: Date; to?: Date; countedOnly?: boolean },
    onChange: (sessions: Session[]) => void,
    onError: (error: SessionError) => void,
  ) => Unsubscribe;
};

type SessionSelection = {
  tagIds: string[];
  bookIds: string[];
  projectIds: string[];
};

type SelectionField = "tagIds" | "bookIds" | "projectIds";

const SELECTION_FIELDS: Record<
  SelectionField,
  { type: "tag" | "book" | "project"; limit: number }
> = {
  tagIds: { type: "tag", limit: SELECTION_LIMITS.tags },
  bookIds: { type: "book", limit: SELECTION_LIMITS.books },
  projectIds: { type: "project", limit: SELECTION_LIMITS.projects },
};

function mapFirebaseError(err: unknown): SessionError {
  if (err instanceof SessionError) return err;

  if (err instanceof FirebaseError) {
    switch (err.code) {
      case "permission-denied":
        return new SessionError(
          "permission-denied",
          "You do not have permission to perform this action.",
        );
      case "unavailable":
      case "deadline-exceeded":
        return new SessionError(
          "network",
          "Network error. Check your connection and try again.",
        );
    }
  }

  return new SessionError("unknown", "Something went wrong. Please try again.");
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

function toPauses(value: unknown): Pause[] {
  if (!Array.isArray(value)) return [];

  const pauses: Pause[] = [];

  for (const item of value) {
    if (typeof item !== "object" || item === null) continue;

    const start = toOptionalDate((item as DocumentData).start);
    const end = toOptionalDate((item as DocumentData).end);

    if (start && end) {
      pauses.push({ start, end });
    }
  }

  return pauses;
}

function toSession(snapshot: DocumentSnapshot, timezone: string): Session {
  const data = snapshot.data() ?? {};
  const startedAt = toDate(data.startedAt);
  const session: Session = {
    id: snapshot.id,
    startedAt,
    endedAt: toDate(data.endedAt),
    pauses: toPauses(data.pauses),
    pausedSec: typeof data.pausedSec === "number" ? data.pausedSec : 0,
    durationSec: typeof data.durationSec === "number" ? data.durationSec : 0,
    counted: data.counted === true,
    // Legacy docs may predate the field; derive it from the stored instant.
    day:
      typeof data.day === "string"
        ? data.day
        : zonedDayKey(startedAt, timezone),
    tagIds: toStringArray(data.tagIds),
    categoryIds: toStringArray(data.categoryIds),
    bookIds: toStringArray(data.bookIds),
    projectIds: toStringArray(data.projectIds),
    createdAt: toDate(data.createdAt),
    modifiedAt: toDate(data.modifiedAt),
    deletedAt: toOptionalDate(data.deletedAt),
  };

  if (typeof data.billingRateSnapshot === "number") {
    session.billingRateSnapshot = data.billingRateSnapshot;
  }

  if (typeof data.note === "string") {
    session.note = data.note;
  }

  return session;
}

function isDeleted(data: DocumentData): boolean {
  return data.deletedAt !== null && data.deletedAt !== undefined;
}

function normalizeIdList(value: unknown, field: SelectionField): string[] {
  const spec = SELECTION_FIELDS[field];

  if (!Array.isArray(value)) {
    throw new SessionError("validation", "Selection is invalid.", field);
  }

  if (value.length > spec.limit) {
    throw new SessionError(
      "validation",
      `You can select at most ${spec.limit} ${spec.type}${spec.limit === 1 ? "" : "s"}.`,
      field,
    );
  }

  const seen = new Set<string>();

  for (const id of value) {
    if (typeof id !== "string" || !isId(spec.type, id)) {
      throw new SessionError("validation", "Selection is invalid.", field);
    }

    if (seen.has(id)) {
      throw new SessionError(
        "validation",
        "Selection contains duplicate items.",
        field,
      );
    }

    seen.add(id);
  }

  return [...value];
}

function normalizeSelection(
  selection: Partial<SessionSelection>,
): SessionSelection {
  return {
    tagIds: normalizeIdList(selection.tagIds ?? [], "tagIds"),
    bookIds: normalizeIdList(selection.bookIds ?? [], "bookIds"),
    projectIds: normalizeIdList(selection.projectIds ?? [], "projectIds"),
  };
}

function normalizeNote(value: unknown): string | undefined {
  if (value === undefined) return undefined;

  if (typeof value !== "string") {
    throw new SessionError("validation", "Note is invalid.", "note");
  }

  const trimmed = value.trim();

  if (trimmed.length === 0) return undefined;

  if (trimmed.length > MAX_NOTE_LENGTH) {
    throw new SessionError(
      "validation",
      `Note cannot be longer than ${MAX_NOTE_LENGTH} characters.`,
      "note",
    );
  }

  return trimmed;
}

function sameIds(a: string[], b: string[]): boolean {
  return a.length === b.length && a.every((id, index) => id === b[index]);
}

function samePauses(a: Pause[], b: Pause[]): boolean {
  return (
    a.length === b.length &&
    a.every(
      (pause, index) =>
        pause.start.getTime() === b[index].start.getTime() &&
        pause.end.getTime() === b[index].end.getTime(),
    )
  );
}

function toPauseTimestamps(pauses: Pause[]): Array<{
  start: Timestamp;
  end: Timestamp;
}> {
  return pauses.map((pause) => ({
    start: Timestamp.fromDate(pause.start),
    end: Timestamp.fromDate(pause.end),
  }));
}

function shouldAdvanceLastUsed(data: DocumentData, endedAt: Date): boolean {
  return (
    !(data.lastUsedAt instanceof Timestamp) ||
    endedAt.getTime() > data.lastUsedAt.toMillis()
  );
}

function tagSnapshotData(data: DocumentData): {
  categoryId?: string;
  billable: boolean;
  billingRate?: number;
} {
  return {
    categoryId:
      typeof data.categoryId === "string" ? data.categoryId : undefined,
    billable: data.billable === true,
    billingRate:
      typeof data.billingRate === "number" ? data.billingRate : undefined,
  };
}

function isValidTimezone(timezone: string): boolean {
  try {
    new Intl.DateTimeFormat("en-CA", { timeZone: timezone });
    return true;
  } catch {
    return false;
  }
}

export function createSessionManager(
  uid: string,
  timezone: string,
): SessionManager {
  const ownerId = typeof uid === "string" ? uid.trim() : "";

  if (!ownerId) {
    throw new SessionError("validation", "User id is required.");
  }

  if (typeof timezone !== "string" || !isValidTimezone(timezone)) {
    throw new SessionError("validation", "Timezone is invalid.");
  }

  const tagsRef = collection(db, "users", ownerId, "tags");
  const booksRef = collection(db, "users", ownerId, "books");
  const projectsRef = collection(db, "users", ownerId, "projects");
  const sessionsRef = collection(db, "users", ownerId, "sessions");
  const daysRef = collection(db, "users", ownerId, "days");
  const streakRef = doc(db, "users", ownerId, "state", "streak");

  const readDocs = (
    ref: typeof tagsRef,
    ids: string[],
  ): Promise<DocumentSnapshot[]> => {
    return Promise.all(ids.map((id) => getDoc(doc(ref, id))));
  };

  /** Current `minSec` plus the existing day totals for `keys`. */
  const readDayContext = async (
    keys: string[],
  ): Promise<{
    minSec: number;
    totals: Map<string, { totalSec: number; sessionCount: number }>;
  }> => {
    const unique = [...new Set(keys)];
    const [streakSnapshot, daySnapshots] = await Promise.all([
      getDoc(streakRef),
      Promise.all(unique.map((key) => getDoc(doc(daysRef, key)))),
    ]);
    const rawMin = streakSnapshot.data()?.minSec;
    const minSec = typeof rawMin === "number" ? rawMin : STREAK_DEFAULTS.minSec;
    const totals = new Map<
      string,
      { totalSec: number; sessionCount: number }
    >();

    unique.forEach((key, index) => {
      const data = daySnapshots[index]?.data();
      totals.set(key, {
        totalSec: typeof data?.totalSec === "number" ? data.totalSec : 0,
        sessionCount:
          typeof data?.sessionCount === "number" ? data.sessionCount : 0,
      });
    });

    return { minSec, totals };
  };

  /**
   * Apply per-day deltas to a batch as absolute values. Never deletes a day
   * doc, and clamps at zero so a drifted counter can never fail the rules.
   *
   * Known limitation: two devices writing the same day at the same instant can
   * race, because this is not a transaction. `rebuildDays` repairs it.
   */
  const applyDayDeltas = (
    batch: WriteBatch,
    deltas: Map<string, { sec: number; count: number }>,
    context: {
      minSec: number;
      totals: Map<string, { totalSec: number; sessionCount: number }>;
    },
  ): void => {
    for (const [key, delta] of deltas) {
      if (delta.sec === 0 && delta.count === 0) continue;

      const current = context.totals.get(key) ?? {
        totalSec: 0,
        sessionCount: 0,
      };

      batch.set(doc(daysRef, key), {
        totalSec: Math.max(0, current.totalSec + delta.sec),
        sessionCount: Math.max(0, current.sessionCount + delta.count),
        requiredSec: context.minSec,
        modifiedAt: serverTimestamp(),
      });
    }
  };

  const prepareSessionCreate = async (
    input: SessionInput,
    opts?: { lenient?: boolean },
  ): Promise<PreparedSession> => {
    const lenient = opts?.lenient === true;
    const now = new Date();
    const startedAt = input?.startedAt;
    const endedAt = input?.endedAt;

    const timeCheck = checkSessionTimes({
      startedAt,
      endedAt,
      now,
    });

    if (!timeCheck.ok) {
      throw new SessionError("validation", timeCheck.message, timeCheck.field);
    }

    const rawPauses = input?.pauses ?? [];

    if (rawPauses.length > MAX_PAUSES) {
      throw new SessionError(
        "validation",
        `A session cannot have more than ${MAX_PAUSES} pauses.`,
        "pauses",
      );
    }

    const computed = computeSessionTimes({
      startedAtMs: startedAt.getTime(),
      endedAtMs: endedAt.getTime(),
      pauses: normalizePauses(
        rawPauses,
        startedAt.getTime(),
        endedAt.getTime(),
      ),
    });

    if (computed.durationSec === 0) {
      throw new SessionError(
        "validation",
        "A session must be at least 1 second long.",
        "endedAt",
      );
    }

    const selection = normalizeSelection({
      tagIds: input?.tagIds,
      bookIds: input?.bookIds,
      projectIds: input?.projectIds,
    });

    const [tagSnapshots, bookSnapshots, projectSnapshots] = await Promise.all([
      readDocs(tagsRef, selection.tagIds),
      readDocs(booksRef, selection.bookIds),
      readDocs(projectsRef, selection.projectIds),
    ]);

    if (!lenient) {
      const assertExists = (
        snapshots: DocumentSnapshot[],
        field: SelectionField,
        label: string,
      ) => {
        for (const snapshot of snapshots) {
          if (!snapshot.exists() || isDeleted(snapshot.data()!)) {
            throw new SessionError(
              "item-not-found",
              `${label} not found.`,
              field,
            );
          }
        }
      };

      assertExists(tagSnapshots, "tagIds", "Tag");
      assertExists(bookSnapshots, "bookIds", "Book");
      assertExists(projectSnapshots, "projectIds", "Project");
    }

    const tags = tagSnapshots
      .filter((snapshot) => snapshot.exists())
      .map((snapshot) => tagSnapshotData(snapshot.data()!));
    const categoryIds = snapshotCategoryIds(tags);
    const billingRateSnapshot = pickBillingRate(tags);
    const note = normalizeNote(input?.note);

    const id = newId("session");
    const sessionRef = doc(sessionsRef, id);
    const counted = isCounted(computed.durationSec);
    const clientNow = new Date();
    const day = zonedDayKey(startedAt, timezone);
    const dayContext = await readDayContext(counted ? [day] : []);

    const session: Session = {
      id,
      startedAt,
      endedAt,
      pauses: computed.pauses,
      pausedSec: computed.pausedSec,
      durationSec: computed.durationSec,
      counted,
      day,
      tagIds: selection.tagIds,
      categoryIds,
      bookIds: selection.bookIds,
      projectIds: selection.projectIds,
      createdAt: clientNow,
      modifiedAt: clientNow,
      deletedAt: null,
    };

    if (billingRateSnapshot !== undefined) {
      session.billingRateSnapshot = billingRateSnapshot;
    }

    if (note !== undefined) {
      session.note = note;
    }

    const apply = (batch: WriteBatch): void => {
      const write: DocumentData = {
        startedAt: Timestamp.fromDate(startedAt),
        endedAt: Timestamp.fromDate(endedAt),
        pauses: toPauseTimestamps(computed.pauses),
        pausedSec: computed.pausedSec,
        durationSec: computed.durationSec,
        counted,
        day,
        tagIds: selection.tagIds,
        categoryIds,
        bookIds: selection.bookIds,
        projectIds: selection.projectIds,
        createdAt: serverTimestamp(),
        modifiedAt: serverTimestamp(),
        deletedAt: null,
      };

      if (billingRateSnapshot !== undefined) {
        write.billingRateSnapshot = billingRateSnapshot;
      }

      if (note !== undefined) {
        write.note = note;
      }

      batch.set(sessionRef, write);

      if (counted) {
        applyDayDeltas(
          batch,
          new Map([[day, { sec: computed.durationSec, count: 1 }]]),
          dayContext,
        );
      }

      for (const snapshot of tagSnapshots) {
        if (
          snapshot.exists() &&
          shouldAdvanceLastUsed(snapshot.data()!, endedAt)
        ) {
          batch.update(snapshot.ref, {
            lastUsedAt: Timestamp.fromDate(endedAt),
          });
        }
      }

      for (const snapshot of bookSnapshots) {
        if (
          snapshot.exists() &&
          shouldAdvanceLastUsed(snapshot.data()!, endedAt)
        ) {
          batch.update(snapshot.ref, {
            lastUsedAt: Timestamp.fromDate(endedAt),
          });
        }
      }

      for (const snapshot of projectSnapshots) {
        if (!snapshot.exists()) continue;

        const update: DocumentData = {};

        if (shouldAdvanceLastUsed(snapshot.data()!, endedAt)) {
          update.lastUsedAt = Timestamp.fromDate(endedAt);
        }

        if (counted) {
          update.spentSec = increment(computed.durationSec);
        }

        if (Object.keys(update).length > 0) {
          batch.update(snapshot.ref, update);
        }
      }
    };

    return { session, apply };
  };

  const createSession = async (input: SessionInput): Promise<Session> => {
    try {
      const prepared = await prepareSessionCreate(input);
      const batch = writeBatch(db);
      prepared.apply(batch);
      await batch.commit();
      return prepared.session;
    } catch (err) {
      throw mapFirebaseError(err);
    }
  };

  const getSession = async (
    id: string,
    opts?: { includeDeleted?: boolean },
  ): Promise<Session | null> => {
    try {
      const snapshot = await getDoc(doc(sessionsRef, id));

      if (!snapshot.exists()) return null;
      if (!opts?.includeDeleted && isDeleted(snapshot.data()!)) return null;

      return toSession(snapshot, timezone);
    } catch (err) {
      throw mapFirebaseError(err);
    }
  };

  const updateSession = async (
    id: string,
    patch: SessionPatch,
  ): Promise<Session> => {
    try {
      const sessionRef = doc(sessionsRef, id);
      const snapshot = await getDoc(sessionRef);

      if (!snapshot.exists() || isDeleted(snapshot.data()!)) {
        throw new SessionError("not-found", "Session not found.");
      }

      const existing = toSession(snapshot, timezone);
      const timesProvided =
        patch.startedAt !== undefined ||
        patch.endedAt !== undefined ||
        patch.pauses !== undefined;
      const nextStartedAt = patch.startedAt ?? existing.startedAt;
      const nextEndedAt = patch.endedAt ?? existing.endedAt;
      const rawPauses = patch.pauses ?? existing.pauses;
      const timesChanged =
        timesProvided &&
        (nextStartedAt.getTime() !== existing.startedAt.getTime() ||
          nextEndedAt.getTime() !== existing.endedAt.getTime() ||
          !samePauses(rawPauses, existing.pauses));

      let nextPauses = existing.pauses;
      let nextPausedSec = existing.pausedSec;
      let nextDurationSec = existing.durationSec;
      let nextCounted = existing.counted;

      if (timesChanged) {
        if (rawPauses.length > MAX_PAUSES) {
          throw new SessionError(
            "validation",
            `A session cannot have more than ${MAX_PAUSES} pauses.`,
            "pauses",
          );
        }

        const timeCheck = checkSessionTimes({
          startedAt: nextStartedAt,
          endedAt: nextEndedAt,
          now: new Date(),
        });

        if (!timeCheck.ok) {
          throw new SessionError(
            "validation",
            timeCheck.message,
            timeCheck.field,
          );
        }

        const computed = computeSessionTimes({
          startedAtMs: nextStartedAt.getTime(),
          endedAtMs: nextEndedAt.getTime(),
          pauses: normalizePauses(
            rawPauses,
            nextStartedAt.getTime(),
            nextEndedAt.getTime(),
          ),
        });

        if (computed.durationSec === 0) {
          throw new SessionError(
            "validation",
            "A session must be at least 1 second long.",
            "endedAt",
          );
        }

        nextPauses = computed.pauses;
        nextPausedSec = computed.pausedSec;
        nextDurationSec = computed.durationSec;
        nextCounted = isCounted(computed.durationSec);
      }

      const tagIdsProvided = patch.tagIds !== undefined;
      const bookIdsProvided = patch.bookIds !== undefined;
      const projectIdsProvided = patch.projectIds !== undefined;
      const nextTagIds = tagIdsProvided
        ? normalizeIdList(patch.tagIds, "tagIds")
        : existing.tagIds;
      const nextBookIds = bookIdsProvided
        ? normalizeIdList(patch.bookIds, "bookIds")
        : existing.bookIds;
      const nextProjectIds = projectIdsProvided
        ? normalizeIdList(patch.projectIds, "projectIds")
        : existing.projectIds;

      const tagsChanged = !sameIds(nextTagIds, existing.tagIds);
      const booksChanged = !sameIds(nextBookIds, existing.bookIds);
      const projectsChanged = !sameIds(nextProjectIds, existing.projectIds);
      const noteProvided = patch.note !== undefined;
      let nextNote = existing.note;

      if (noteProvided) {
        nextNote = patch.note === null ? undefined : normalizeNote(patch.note);
      }

      const noteChanged = noteProvided && nextNote !== existing.note;

      if (
        !timesChanged &&
        !tagsChanged &&
        !booksChanged &&
        !projectsChanged &&
        !noteChanged
      ) {
        return existing;
      }

      const newTagIds = tagsChanged
        ? nextTagIds.filter((item) => !existing.tagIds.includes(item))
        : [];
      const newBookIds = booksChanged
        ? nextBookIds.filter((item) => !existing.bookIds.includes(item))
        : [];
      const newProjectIds = projectsChanged
        ? nextProjectIds.filter((item) => !existing.projectIds.includes(item))
        : [];

      const projectReadIds =
        timesChanged || projectsChanged
          ? [...new Set([...existing.projectIds, ...nextProjectIds])]
          : [];

      const [tagSnapshots, bookSnapshots, projectSnapshots] = await Promise.all(
        [
          tagsChanged ? readDocs(tagsRef, nextTagIds) : Promise.resolve([]),
          booksChanged ? readDocs(booksRef, newBookIds) : Promise.resolve([]),
          projectReadIds.length > 0
            ? readDocs(projectsRef, projectReadIds)
            : Promise.resolve([]),
        ],
      );

      const tagById = new Map(
        tagsChanged
          ? nextTagIds.map((item, index) => [item, tagSnapshots[index]])
          : [],
      );
      const bookById = new Map(
        booksChanged
          ? newBookIds.map((item, index) => [item, bookSnapshots[index]])
          : [],
      );
      const projectById = new Map(
        projectReadIds.map((item, index) => [item, projectSnapshots[index]]),
      );

      // `day` is recomputed only when the start moves; otherwise the stored
      // day is authoritative so a timezone change cannot reassign it.
      const nextDay =
        nextStartedAt.getTime() === existing.startedAt.getTime()
          ? existing.day
          : zonedDayKey(nextStartedAt, timezone);
      const dayDeltas = diffDayContributions(
        dayContribution(existing),
        dayContribution({
          day: nextDay,
          counted: nextCounted,
          durationSec: nextDurationSec,
        }),
      );
      const dayContext = await readDayContext([...dayDeltas.keys()]);

      for (const item of newTagIds) {
        const snap = tagById.get(item);

        if (!snap?.exists() || isDeleted(snap.data()!)) {
          throw new SessionError("item-not-found", "Tag not found.", "tagIds");
        }
      }

      for (const item of newBookIds) {
        const snap = bookById.get(item);

        if (!snap?.exists() || isDeleted(snap.data()!)) {
          throw new SessionError(
            "item-not-found",
            "Book not found.",
            "bookIds",
          );
        }
      }

      for (const item of newProjectIds) {
        const snap = projectById.get(item);

        if (!snap?.exists() || isDeleted(snap.data()!)) {
          throw new SessionError(
            "item-not-found",
            "Project not found.",
            "projectIds",
          );
        }
      }

      let nextCategoryIds = existing.categoryIds;
      let nextBillingRate = existing.billingRateSnapshot;

      if (tagsChanged) {
        const tags: Array<
          Pick<Tag, "categoryId" | "billable" | "billingRate">
        > = [];

        for (const item of nextTagIds) {
          const snap = tagById.get(item);

          if (!snap?.exists()) continue;

          tags.push(tagSnapshotData(snap.data()!));
        }

        nextCategoryIds = snapshotCategoryIds(tags);
        nextBillingRate = pickBillingRate(tags);
      }

      const before = new Map<string, number>();
      const after = new Map<string, number>();

      for (const item of existing.projectIds) {
        before.set(item, contributionSec(existing));
      }

      for (const item of nextProjectIds) {
        after.set(
          item,
          contributionSec({
            counted: nextCounted,
            durationSec: nextDurationSec,
          }),
        );
      }

      const deltas = diffProjectContributions(before, after);
      const projectUpdates = new Map<string, DocumentData>();
      const ensureUpdate = (item: string): DocumentData => {
        let update = projectUpdates.get(item);

        if (!update) {
          update = {};
          projectUpdates.set(item, update);
        }

        return update;
      };

      for (const item of newProjectIds) {
        const snap = projectById.get(item);

        if (
          snap?.exists() &&
          shouldAdvanceLastUsed(snap.data()!, nextEndedAt)
        ) {
          ensureUpdate(item).lastUsedAt = Timestamp.fromDate(nextEndedAt);
        }
      }

      for (const [item, delta] of deltas) {
        const snap = projectById.get(item);

        if (snap?.exists()) {
          ensureUpdate(item).spentSec = increment(delta);
        }
      }

      const batch = writeBatch(db);
      let wroteSomething = false;

      for (const item of newTagIds) {
        const snap = tagById.get(item);

        if (
          snap?.exists() &&
          shouldAdvanceLastUsed(snap.data()!, nextEndedAt)
        ) {
          batch.update(snap.ref, {
            lastUsedAt: Timestamp.fromDate(nextEndedAt),
          });
          wroteSomething = true;
        }
      }

      for (const item of newBookIds) {
        const snap = bookById.get(item);

        if (
          snap?.exists() &&
          shouldAdvanceLastUsed(snap.data()!, nextEndedAt)
        ) {
          batch.update(snap.ref, {
            lastUsedAt: Timestamp.fromDate(nextEndedAt),
          });
          wroteSomething = true;
        }
      }

      for (const [item, update] of projectUpdates) {
        const snap = projectById.get(item);

        if (snap?.exists() && Object.keys(update).length > 0) {
          batch.update(snap.ref, update);
          wroteSomething = true;
        }
      }

      batch.update(sessionRef, {
        startedAt: Timestamp.fromDate(nextStartedAt),
        endedAt: Timestamp.fromDate(nextEndedAt),
        pauses: toPauseTimestamps(nextPauses),
        pausedSec: nextPausedSec,
        durationSec: nextDurationSec,
        counted: nextCounted,
        day: nextDay,
        tagIds: nextTagIds,
        categoryIds: nextCategoryIds,
        bookIds: nextBookIds,
        projectIds: nextProjectIds,
        billingRateSnapshot:
          nextBillingRate === undefined ? deleteField() : nextBillingRate,
        note: nextNote === undefined ? deleteField() : nextNote,
        modifiedAt: serverTimestamp(),
      });
      wroteSomething = true;

      applyDayDeltas(batch, dayDeltas, dayContext);

      if (!wroteSomething) {
        return existing;
      }

      await batch.commit();

      const updated: Session = {
        ...existing,
        startedAt: nextStartedAt,
        endedAt: nextEndedAt,
        pauses: nextPauses,
        pausedSec: nextPausedSec,
        durationSec: nextDurationSec,
        counted: nextCounted,
        day: nextDay,
        tagIds: nextTagIds,
        categoryIds: nextCategoryIds,
        bookIds: nextBookIds,
        projectIds: nextProjectIds,
        modifiedAt: new Date(),
      };

      if (nextBillingRate === undefined) {
        delete updated.billingRateSnapshot;
      } else {
        updated.billingRateSnapshot = nextBillingRate;
      }

      if (nextNote === undefined) {
        delete updated.note;
      } else {
        updated.note = nextNote;
      }

      return updated;
    } catch (err) {
      throw mapFirebaseError(err);
    }
  };

  const applyProjectContribution = async (
    projectIds: string[],
    session: Pick<Session, "counted" | "durationSec">,
    direction: 1 | -1,
  ): Promise<WriteBatch | null> => {
    const contribution = contributionSec(session);

    if (projectIds.length === 0 || contribution === 0) {
      return null;
    }

    const snapshots = await readDocs(projectsRef, projectIds);
    const batch = writeBatch(db);
    let wroteSomething = false;

    for (const snapshot of snapshots) {
      if (!snapshot.exists()) continue;

      batch.update(snapshot.ref, {
        spentSec: increment(direction * contribution),
      });
      wroteSomething = true;
    }

    return wroteSomething ? batch : null;
  };

  const deleteSession = async (id: string): Promise<void> => {
    try {
      const sessionRef = doc(sessionsRef, id);
      const snapshot = await getDoc(sessionRef);

      if (!snapshot.exists()) {
        throw new SessionError("not-found", "Session not found.");
      }

      const existing = toSession(snapshot, timezone);

      if (existing.deletedAt !== null) {
        throw new SessionError(
          "already-deleted",
          "Session is already deleted.",
        );
      }

      const contribution = dayContribution(existing);
      const dayDeltas = diffDayContributions(contribution, undefined);
      const [projectBatch, dayContext] = await Promise.all([
        applyProjectContribution(existing.projectIds, existing, -1),
        readDayContext([...dayDeltas.keys()]),
      ]);
      const batch = projectBatch ?? writeBatch(db);

      batch.update(sessionRef, {
        // Rewritten so a legacy doc without `day` still satisfies the update
        // rules, which require the field on the merged document.
        day: existing.day,
        deletedAt: serverTimestamp(),
        modifiedAt: serverTimestamp(),
      });
      applyDayDeltas(batch, dayDeltas, dayContext);

      await batch.commit();
    } catch (err) {
      throw mapFirebaseError(err);
    }
  };

  const restoreSession = async (id: string): Promise<Session> => {
    try {
      const sessionRef = doc(sessionsRef, id);
      const snapshot = await getDoc(sessionRef);

      if (!snapshot.exists()) {
        throw new SessionError("not-found", "Session not found.");
      }

      const existing = toSession(snapshot, timezone);

      if (existing.deletedAt === null) {
        throw new SessionError("not-deleted", "Session is not deleted.");
      }

      const contribution = dayContribution(existing);
      const dayDeltas = diffDayContributions(undefined, contribution);
      const [projectBatch, dayContext] = await Promise.all([
        applyProjectContribution(existing.projectIds, existing, 1),
        readDayContext([...dayDeltas.keys()]),
      ]);
      const batch = projectBatch ?? writeBatch(db);

      batch.update(sessionRef, {
        day: existing.day,
        deletedAt: null,
        modifiedAt: serverTimestamp(),
      });
      applyDayDeltas(batch, dayDeltas, dayContext);

      await batch.commit();

      return { ...existing, deletedAt: null, modifiedAt: new Date() };
    } catch (err) {
      throw mapFirebaseError(err);
    }
  };

  const listSessions = async (
    options: { limit?: number; cursor?: Cursor } & SessionFilters = {},
  ): Promise<{ sessions: Session[]; nextCursor: Cursor | null }> => {
    const limitCount = options.limit ?? 30;

    if (!Number.isInteger(limitCount) || limitCount < 1) {
      throw new SessionError("validation", "Limit must be a positive integer.");
    }

    const arrayFilters = [
      options.tagId,
      options.bookId,
      options.projectId,
      options.categoryId,
    ].filter((value) => value !== undefined);

    if (arrayFilters.length > 1) {
      throw new SessionError(
        "validation",
        "Only one tag, book, project or category filter is allowed.",
      );
    }

    try {
      const constraints: QueryConstraint[] = [where("deletedAt", "==", null)];

      if (options.tagId !== undefined) {
        constraints.push(where("tagIds", "array-contains", options.tagId));
      } else if (options.bookId !== undefined) {
        constraints.push(where("bookIds", "array-contains", options.bookId));
      } else if (options.projectId !== undefined) {
        constraints.push(
          where("projectIds", "array-contains", options.projectId),
        );
      } else if (options.categoryId !== undefined) {
        constraints.push(
          where("categoryIds", "array-contains", options.categoryId),
        );
      }

      if (options.countedOnly) {
        constraints.push(where("counted", "==", true));
      }

      if (options.from !== undefined) {
        constraints.push(
          where("startedAt", ">=", Timestamp.fromDate(options.from)),
        );
      }

      if (options.to !== undefined) {
        constraints.push(
          where("startedAt", "<", Timestamp.fromDate(options.to)),
        );
      }

      constraints.push(orderBy("startedAt", "desc"));

      if (options.cursor !== undefined && options.cursor !== null) {
        constraints.push(startAfter(options.cursor as DocumentSnapshot));
      }

      constraints.push(limit(limitCount));

      const snapshot = await getDocs(query(sessionsRef, ...constraints));
      const sessions = snapshot.docs.map((doc) => toSession(doc, timezone));
      const nextCursor =
        snapshot.docs.length < limitCount
          ? null
          : (snapshot.docs[snapshot.docs.length - 1] ?? null);

      return { sessions, nextCursor };
    } catch (err) {
      throw mapFirebaseError(err);
    }
  };

  const listSessionsInRange = async (
    filters: SessionFilters,
    opts?: { maxDocs?: number },
  ): Promise<{ sessions: Session[]; truncated: boolean }> => {
    const maxDocs = opts?.maxDocs ?? 2000;

    if (!Number.isInteger(maxDocs) || maxDocs < 1) {
      throw new SessionError(
        "validation",
        "Max docs must be a positive integer.",
      );
    }

    const sessions: Session[] = [];
    const pageSize = Math.min(200, maxDocs);
    let cursor: Cursor | undefined;

    while (true) {
      const remaining = maxDocs - sessions.length;

      if (remaining <= 0) {
        return { sessions, truncated: true };
      }

      const page = await listSessions({
        ...filters,
        limit: Math.min(pageSize, remaining),
        cursor,
      });

      sessions.push(...page.sessions);

      if (!page.nextCursor) {
        return { sessions, truncated: false };
      }

      cursor = page.nextCursor;
    }
  };

  const subscribeSessions = (
    filters: { from: Date; to?: Date; countedOnly?: boolean },
    onChange: (sessions: Session[]) => void,
    onError: (error: SessionError) => void,
  ): Unsubscribe => {
    if (
      !(filters?.from instanceof Date) ||
      Number.isNaN(filters.from.getTime())
    ) {
      throw new SessionError(
        "validation",
        "Start time is invalid.",
        "startedAt",
      );
    }

    const constraints: QueryConstraint[] = [where("deletedAt", "==", null)];

    if (filters.countedOnly) {
      constraints.push(where("counted", "==", true));
    }

    constraints.push(
      where("startedAt", ">=", Timestamp.fromDate(filters.from)),
    );

    if (filters.to !== undefined) {
      constraints.push(where("startedAt", "<", Timestamp.fromDate(filters.to)));
    }

    constraints.push(orderBy("startedAt", "desc"), limit(2000));

    return onSnapshot(
      query(sessionsRef, ...constraints),
      (snapshot) => {
        onChange(snapshot.docs.map((doc) => toSession(doc, timezone)));
      },
      (err) => {
        onError(mapFirebaseError(err));
      },
    );
  };

  return {
    prepareSessionCreate,
    createSession,
    getSession,
    updateSession,
    deleteSession,
    restoreSession,
    listSessions,
    listSessionsInRange,
    subscribeSessions,
  };
}

/**
 * Known limitations:
 * - `lastUsedAt` is never rolled back when a session is edited or deleted.
 * - `spentSec` on projects and `days/{key}` totals are client-maintained
 *   caches, not sources of truth. `rebuildDays` repairs the day totals.
 * - Two devices writing at the same instant can race; batches are not
 *   transactions and the last write wins.
 * - Firestore rules cannot verify `pausedSec` against the pause array, so the
 *   pause math is client-trusted. They cannot verify `day` against the
 *   timezone either, so the client is trusted to derive it from `startedAt`.
 */
