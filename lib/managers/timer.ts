import { FirebaseError } from "firebase/app";
import {
  Timestamp,
  arrayUnion,
  collection,
  deleteField,
  doc,
  getDoc,
  onSnapshot,
  setDoc,
  updateDoc,
  writeBatch,
  type DocumentData,
  type Unsubscribe,
} from "firebase/firestore";
import { db } from "@/lib/firebase";
import { isId } from "@/lib/id";
import { createSessionManager } from "@/lib/managers/session";
import {
  MAX_PAUSES,
  MAX_SESSION_SEC,
  SELECTION_LIMITS,
  computeSessionTimes,
  sumPausesMs,
  type Pause,
} from "@/lib/session-utils";

export const TIMER_LIMITS = SELECTION_LIMITS;

export type TimerSelection = {
  tagIds: string[];
  bookIds: string[];
  projectIds: string[];
};

export type TimerStatus = "idle" | "running" | "paused";

export type ActiveTimer = {
  startedAt: Date;
  selection: TimerSelection;
  pausedAt: Date | null;
  pauses: Pause[];
};

export type StopResult = {
  sessionId: string;
  durationSec: number;
  pausedSec: number;
  counted: boolean;
  truncated: boolean;
};

export type TimerErrorCode =
  | "validation"
  | "not-running"
  | "already-running"
  | "item-not-found"
  | "pause-limit"
  | "permission-denied"
  | "network"
  | "unknown";

export class TimerError extends Error {
  constructor(
    public code: TimerErrorCode,
    message: string,
    public field?: "tagIds" | "bookIds" | "projectIds",
  ) {
    super(message);
    this.name = "TimerError";
  }
}

export type TimerManager = {
  subscribe: (
    onChange: (timer: ActiveTimer | null) => void,
    onError: (error: TimerError) => void,
  ) => Unsubscribe;
  start: (selection: TimerSelection) => Promise<void>;
  pause: () => Promise<void>;
  resume: () => Promise<void>;
  updateSelection: (selection: TimerSelection) => Promise<void>;
  stop: (opts?: { note?: string }) => Promise<StopResult | null>;
  discard: () => Promise<void>;
};

function mapFirebaseError(err: unknown): TimerError {
  if (err instanceof TimerError) return err;

  if (err instanceof FirebaseError) {
    switch (err.code) {
      case "permission-denied":
        return new TimerError(
          "permission-denied",
          "You do not have permission to perform this action.",
        );
      case "unavailable":
      case "deadline-exceeded":
        return new TimerError(
          "network",
          "Network error. Check your connection and try again.",
        );
    }
  }

  return new TimerError("unknown", "Something went wrong. Please try again.");
}

function toDate(value: unknown): Date | null {
  return value instanceof Timestamp ? value.toDate() : null;
}

function toPauses(value: unknown): Pause[] {
  if (!Array.isArray(value)) {
    return [];
  }

  const pauses: Pause[] = [];

  for (const item of value) {
    if (typeof item !== "object" || item === null) {
      continue;
    }

    const start = toDate((item as DocumentData).start);
    const end = toDate((item as DocumentData).end);

    if (start && end) {
      pauses.push({ start, end });
    }
  }

  return pauses;
}

function toActiveTimer(data: DocumentData): ActiveTimer {
  return {
    startedAt: toDate(data.startedAt) ?? new Date(0),
    selection: {
      tagIds: Array.isArray(data.tagIds)
        ? data.tagIds.filter((id): id is string => typeof id === "string")
        : [],
      bookIds: Array.isArray(data.bookIds)
        ? data.bookIds.filter((id): id is string => typeof id === "string")
        : [],
      projectIds: Array.isArray(data.projectIds)
        ? data.projectIds.filter((id): id is string => typeof id === "string")
        : [],
    },
    pausedAt: toDate(data.pausedAt),
    pauses: toPauses(data.pauses),
  };
}

function isDeleted(data: DocumentData): boolean {
  return data.deletedAt !== null && data.deletedAt !== undefined;
}

function normalizeIdList(
  value: unknown,
  type: "tag" | "book" | "project",
  max: number,
  field: "tagIds" | "bookIds" | "projectIds",
): string[] {
  if (!Array.isArray(value)) {
    throw new TimerError("validation", "Selection is invalid.", field);
  }

  if (value.length > max) {
    throw new TimerError(
      "validation",
      `You can select at most ${max} ${type}${max === 1 ? "" : "s"}.`,
      field,
    );
  }

  const seen = new Set<string>();

  for (const id of value) {
    if (typeof id !== "string" || !isId(type, id)) {
      throw new TimerError("validation", "Selection is invalid.", field);
    }

    if (seen.has(id)) {
      throw new TimerError(
        "validation",
        "Selection contains duplicate items.",
        field,
      );
    }

    seen.add(id);
  }

  return [...value];
}

function normalizeSelection(selection: unknown): TimerSelection {
  const value =
    typeof selection === "object" && selection !== null
      ? (selection as Partial<TimerSelection>)
      : {};

  return {
    tagIds: normalizeIdList(
      value.tagIds ?? [],
      "tag",
      TIMER_LIMITS.tags,
      "tagIds",
    ),
    bookIds: normalizeIdList(
      value.bookIds ?? [],
      "book",
      TIMER_LIMITS.books,
      "bookIds",
    ),
    projectIds: normalizeIdList(
      value.projectIds ?? [],
      "project",
      TIMER_LIMITS.projects,
      "projectIds",
    ),
  };
}

function selectionToDocument(selection: TimerSelection): DocumentData {
  return {
    tagIds: selection.tagIds,
    bookIds: selection.bookIds,
    projectIds: selection.projectIds,
  };
}

export function getElapsedSec(timer: ActiveTimer, nowMs: number): number {
  const endMs = Math.min(nowMs, timer.pausedAt?.getTime() ?? nowMs);

  return Math.max(
    0,
    Math.floor(
      (endMs - timer.startedAt.getTime() - sumPausesMs(timer.pauses)) / 1000,
    ),
  );
}

export function createTimerManager(
  uid: string,
  timezone: string,
): TimerManager {
  const ownerId = typeof uid === "string" ? uid.trim() : "";

  if (!ownerId) {
    throw new TimerError("validation", "User id is required.");
  }

  const timerRef = doc(db, "users", ownerId, "state", "activeTimer");
  const tagsRef = collection(db, "users", ownerId, "tags");
  const booksRef = collection(db, "users", ownerId, "books");
  const projectsRef = collection(db, "users", ownerId, "projects");

  const assertSelectionItems = async (
    selection: TimerSelection,
  ): Promise<void> => {
    const [tagSnapshots, bookSnapshots, projectSnapshots] = await Promise.all([
      Promise.all(selection.tagIds.map((id) => getDoc(doc(tagsRef, id)))),
      Promise.all(selection.bookIds.map((id) => getDoc(doc(booksRef, id)))),
      Promise.all(
        selection.projectIds.map((id) => getDoc(doc(projectsRef, id))),
      ),
    ]);

    for (const snapshot of tagSnapshots) {
      if (!snapshot.exists() || isDeleted(snapshot.data())) {
        throw new TimerError("item-not-found", "Tag not found.", "tagIds");
      }
    }

    for (const snapshot of bookSnapshots) {
      if (!snapshot.exists() || isDeleted(snapshot.data())) {
        throw new TimerError("item-not-found", "Book not found.", "bookIds");
      }
    }

    for (const snapshot of projectSnapshots) {
      if (!snapshot.exists() || isDeleted(snapshot.data())) {
        throw new TimerError(
          "item-not-found",
          "Project not found.",
          "projectIds",
        );
      }
    }
  };

  const subscribe = (
    onChange: (timer: ActiveTimer | null) => void,
    onError: (error: TimerError) => void,
  ): Unsubscribe => {
    return onSnapshot(
      timerRef,
      (snapshot) => {
        onChange(snapshot.exists() ? toActiveTimer(snapshot.data()) : null);
      },
      (err) => {
        onError(mapFirebaseError(err));
      },
    );
  };

  const start = async (selection: TimerSelection): Promise<void> => {
    const normalized = normalizeSelection(selection);

    try {
      const snapshot = await getDoc(timerRef);

      if (snapshot.exists()) {
        throw new TimerError("already-running", "A timer is already running.");
      }

      await assertSelectionItems(normalized);

      await setDoc(timerRef, {
        startedAt: Timestamp.now(),
        ...selectionToDocument(normalized),
        pauses: [],
      });
    } catch (err) {
      throw mapFirebaseError(err);
    }
  };

  const pause = async (): Promise<void> => {
    try {
      const snapshot = await getDoc(timerRef);

      if (!snapshot.exists()) {
        throw new TimerError("not-running", "No timer is running.");
      }

      const data = snapshot.data();

      if (data.pausedAt instanceof Timestamp) {
        return;
      }

      const pauses = Array.isArray(data.pauses) ? data.pauses : [];

      if (pauses.length >= MAX_PAUSES) {
        throw new TimerError(
          "pause-limit",
          "Pause limit reached. Reset to save.",
        );
      }

      await updateDoc(timerRef, { pausedAt: Timestamp.now() });
    } catch (err) {
      throw mapFirebaseError(err);
    }
  };

  const resume = async (): Promise<void> => {
    try {
      const snapshot = await getDoc(timerRef);

      if (!snapshot.exists()) {
        throw new TimerError("not-running", "No timer is running.");
      }

      const data = snapshot.data();

      if (!(data.pausedAt instanceof Timestamp)) {
        return;
      }

      const start = data.pausedAt;
      const end = Timestamp.now();

      if (end.toMillis() <= start.toMillis()) {
        await updateDoc(timerRef, { pausedAt: deleteField() });
        return;
      }

      // Read-then-write is not transactional. Two devices acting in the same
      // instant can race; arrayUnion keeps concurrent resumes from losing
      // closed pauses.
      await updateDoc(timerRef, {
        pauses: arrayUnion({ start, end }),
        pausedAt: deleteField(),
      });
    } catch (err) {
      throw mapFirebaseError(err);
    }
  };

  const updateSelection = async (selection: TimerSelection): Promise<void> => {
    const normalized = normalizeSelection(selection);

    try {
      const snapshot = await getDoc(timerRef);

      if (!snapshot.exists()) {
        throw new TimerError("not-running", "No timer is running.");
      }

      await assertSelectionItems(normalized);

      await updateDoc(timerRef, {
        tagIds: normalized.tagIds,
        bookIds: normalized.bookIds,
        projectIds: normalized.projectIds,
      });
    } catch (err) {
      throw mapFirebaseError(err);
    }
  };

  const stop = async (opts?: { note?: string }): Promise<StopResult | null> => {
    try {
      const snapshot = await getDoc(timerRef);

      if (!snapshot.exists()) {
        throw new TimerError("not-running", "No timer is running.");
      }

      const timer = toActiveTimer(snapshot.data());
      let endedAt = timer.pausedAt
        ? Timestamp.fromDate(timer.pausedAt)
        : Timestamp.now();
      let truncated = false;
      const latestEndMs = timer.startedAt.getTime() + MAX_SESSION_SEC * 1000;

      if (endedAt.toMillis() > latestEndMs) {
        endedAt = Timestamp.fromMillis(latestEndMs);
        truncated = true;
      }

      const { durationSec } = computeSessionTimes({
        startedAtMs: timer.startedAt.getTime(),
        endedAtMs: endedAt.toMillis(),
        pauses: timer.pauses,
      });

      if (durationSec === 0) {
        await writeBatch(db).delete(timerRef).commit();
        return null;
      }

      const sessionManager = createSessionManager(ownerId, timezone);
      const prepared = await sessionManager.prepareSessionCreate(
        {
          startedAt: timer.startedAt,
          endedAt: endedAt.toDate(),
          pauses: timer.pauses,
          tagIds: timer.selection.tagIds,
          bookIds: timer.selection.bookIds,
          projectIds: timer.selection.projectIds,
          note: opts?.note,
        },
        { lenient: true },
      );

      const batch = writeBatch(db);
      prepared.apply(batch);
      batch.delete(timerRef);
      await batch.commit();

      return {
        sessionId: prepared.session.id,
        durationSec: prepared.session.durationSec,
        pausedSec: prepared.session.pausedSec,
        counted: prepared.session.counted,
        truncated,
      };
    } catch (err) {
      throw mapFirebaseError(err);
    }
  };

  const discard = async (): Promise<void> => {
    try {
      await writeBatch(db).delete(timerRef).commit();
    } catch (err) {
      throw mapFirebaseError(err);
    }
  };

  return {
    subscribe,
    start,
    pause,
    resume,
    updateSelection,
    stop,
    discard,
  };
}

/**
 * `timezone` is the profile timezone, passed through to the session manager so
 * a saved session gets its `day` and its day totals.
 *
 * Security Rules for users/{uid}/state/activeTimer:
 * - owner only; tagIds.size() <= 2, bookIds.size() <= 4,
 *   projectIds.size() <= 2
 * - tagIds / bookIds / projectIds ids use the TAG_ / BOOK_ / PRJ_ prefixes
 *   (the client validates prefixes; Firestore Rules cannot iterate a list)
 * - pauses is a list with size() <= 200
 * - pausedAt is a timestamp when present
 *
 * Security Rules for users/{uid}/sessions live in lib/managers/session.ts.
 *
 * The owner may update lastUsedAt on tags and books, and lastUsedAt or
 * spentSec on projects. Project spentSec may move in either direction by up to
 * 86,400 seconds per write because editing or deleting a session reverses its
 * contribution.
 */
