import { FirebaseError } from "firebase/app";
import {
  Timestamp,
  collection,
  deleteField,
  doc,
  documentId,
  getDoc,
  getDocs,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
  type DocumentData,
  type DocumentSnapshot,
  type Unsubscribe,
} from "firebase/firestore";
import { db } from "@/lib/firebase";
import {
  addDaysToKey,
  startOfZonedDayKey,
  zonedDayKey,
  type WeekStart,
} from "@/lib/goal-utils";
import { STREAK_DEFAULTS, STREAK_LIMITS } from "@/lib/streak-utils";

export type StreakSettings = {
  targetDays: number;
  minSec: number;
  restWeekdays: WeekStart[];
  best: number;
  bestEndedOn?: string;
};

export type DayTotals = Map<
  string,
  { totalSec: number; sessionCount: number; requiredSec?: number }
>;

export type StreakSettingsPatch = {
  targetDays?: number;
  minSec?: number;
  restWeekdays?: WeekStart[];
};

export type StreakErrorCode =
  "validation" | "permission-denied" | "network" | "unknown";

export type StreakErrorField = "targetDays" | "minSec" | "restWeekdays";

export class StreakError extends Error {
  constructor(
    public code: StreakErrorCode,
    message: string,
    public field?: StreakErrorField,
  ) {
    super(message);
    this.name = "StreakError";
  }
}

export type StreakManager = {
  getSettings: () => Promise<StreakSettings>;
  subscribeSettings: (
    onChange: (settings: StreakSettings) => void,
    onError: (error: StreakError) => void,
  ) => Unsubscribe;
  updateSettings: (patch: StreakSettingsPatch) => Promise<StreakSettings>;
  recordBest: (streak: number, endedOn: string | null) => Promise<boolean>;
  resetBest: () => Promise<void>;
  subscribeDays: (
    fromKey: string,
    toKey: string,
    onChange: (days: DayTotals) => void,
    onError: (error: StreakError) => void,
  ) => Unsubscribe;
  rebuildDays: (opts?: {
    fromKey?: string;
    toKey?: string;
    fillMissingDay?: boolean;
  }) => Promise<{ checked: number; fixed: number }>;
};

const WEEKDAYS: WeekStart[] = ["mon", "tue", "wed", "thu", "fri", "sat", "sun"];

const DAY_KEY_RE = /^\d{4}-\d{2}-\d{2}$/;
const BATCH_WRITE_LIMIT = 400;

function mapFirebaseError(err: unknown): StreakError {
  if (err instanceof StreakError) return err;

  if (err instanceof FirebaseError) {
    switch (err.code) {
      case "permission-denied":
        return new StreakError(
          "permission-denied",
          "You do not have permission to perform this action.",
        );
      case "unavailable":
      case "deadline-exceeded":
        return new StreakError(
          "network",
          "Network error. Check your connection and try again.",
        );
    }
  }

  return new StreakError("unknown", "Something went wrong. Please try again.");
}

function isWeekStart(value: unknown): value is WeekStart {
  return typeof value === "string" && WEEKDAYS.includes(value as WeekStart);
}

function toSettings(data: DocumentData | undefined): StreakSettings {
  const source = data ?? {};
  const targetDays =
    typeof source.targetDays === "number"
      ? source.targetDays
      : STREAK_DEFAULTS.targetDays;
  const minSec =
    typeof source.minSec === "number" ? source.minSec : STREAK_DEFAULTS.minSec;
  const best =
    typeof source.best === "number" ? source.best : STREAK_DEFAULTS.best;
  const restWeekdays = Array.isArray(source.restWeekdays)
    ? source.restWeekdays.filter(isWeekStart)
    : [];
  const settings: StreakSettings = {
    targetDays,
    minSec,
    restWeekdays,
    best,
  };

  if (best > 0 && typeof source.bestEndedOn === "string") {
    settings.bestEndedOn = source.bestEndedOn;
  }

  return settings;
}

const REQUIRED_SESSION_KEYS = [
  "startedAt",
  "endedAt",
  "pauses",
  "pausedSec",
  "durationSec",
  "counted",
  "tagIds",
  "categoryIds",
  "bookIds",
  "projectIds",
  "createdAt",
  "modifiedAt",
  "deletedAt",
] as const;

/** Whether a raw session doc can pass the current update rules once `day` is set. */
function isUpdatableSession(data: DocumentData): boolean {
  // `projectId` is the pre-list field; a doc carrying both fails `hasOnly`.
  if ("projectId" in data) {
    return false;
  }

  return REQUIRED_SESSION_KEYS.every((key) => key in data);
}

function toDayTotals(snapshot: DocumentSnapshot): {
  key: string;
  totalSec: number;
  sessionCount: number;
  requiredSec?: number;
} {
  const data = snapshot.data() ?? {};
  const total: {
    key: string;
    totalSec: number;
    sessionCount: number;
    requiredSec?: number;
  } = {
    key: snapshot.id,
    totalSec: typeof data.totalSec === "number" ? data.totalSec : 0,
    sessionCount: typeof data.sessionCount === "number" ? data.sessionCount : 0,
  };

  if (typeof data.requiredSec === "number") {
    total.requiredSec = data.requiredSec;
  }

  return total;
}

function validatePatch(patch: StreakSettingsPatch): StreakSettingsPatch {
  const next: StreakSettingsPatch = {};

  if (patch.targetDays !== undefined) {
    const [min, max] = STREAK_LIMITS.targetDays;

    if (
      typeof patch.targetDays !== "number" ||
      !Number.isInteger(patch.targetDays) ||
      patch.targetDays < min ||
      patch.targetDays > max
    ) {
      throw new StreakError(
        "validation",
        `Streak goal must be between ${min} and ${max} days.`,
        "targetDays",
      );
    }

    next.targetDays = patch.targetDays;
  }

  if (patch.minSec !== undefined) {
    const [min, max] = STREAK_LIMITS.minSec;

    if (
      typeof patch.minSec !== "number" ||
      !Number.isInteger(patch.minSec) ||
      patch.minSec < min ||
      patch.minSec > max
    ) {
      throw new StreakError(
        "validation",
        "Minimum time must be between 1 minute and 24 hours.",
        "minSec",
      );
    }

    next.minSec = patch.minSec;
  }

  if (patch.restWeekdays !== undefined) {
    const value = patch.restWeekdays;

    if (!Array.isArray(value)) {
      throw new StreakError(
        "validation",
        "Rest days are invalid.",
        "restWeekdays",
      );
    }

    const unique = new Set<WeekStart>();

    for (const item of value) {
      if (!isWeekStart(item)) {
        throw new StreakError(
          "validation",
          "Rest days are invalid.",
          "restWeekdays",
        );
      }

      unique.add(item);
    }

    if (unique.size !== value.length) {
      throw new StreakError(
        "validation",
        "Rest days cannot repeat.",
        "restWeekdays",
      );
    }

    if (unique.size > STREAK_LIMITS.maxRestDays) {
      throw new StreakError(
        "validation",
        `You can pick at most ${STREAK_LIMITS.maxRestDays} rest days.`,
        "restWeekdays",
      );
    }

    next.restWeekdays = [...value];
  }

  return next;
}

export function createStreakManager(
  uid: string,
  timezone: string,
): StreakManager {
  const ownerId = typeof uid === "string" ? uid.trim() : "";

  if (!ownerId) {
    throw new StreakError("validation", "User id is required.");
  }

  const streakRef = doc(db, "users", ownerId, "state", "streak");
  const daysRef = collection(db, "users", ownerId, "days");

  const getSettings = async (): Promise<StreakSettings> => {
    try {
      const snapshot = await getDoc(streakRef);

      return toSettings(snapshot.exists() ? snapshot.data() : undefined);
    } catch (err) {
      throw mapFirebaseError(err);
    }
  };

  const subscribeSettings = (
    onChange: (settings: StreakSettings) => void,
    onError: (error: StreakError) => void,
  ): Unsubscribe => {
    return onSnapshot(
      streakRef,
      (snapshot) => {
        onChange(toSettings(snapshot.exists() ? snapshot.data() : undefined));
      },
      (err) => {
        onError(mapFirebaseError(err));
      },
    );
  };

  const updateSettings = async (
    patch: StreakSettingsPatch,
  ): Promise<StreakSettings> => {
    const valid = validatePatch(patch);

    try {
      const snapshot = await getDoc(streakRef);
      const existing = toSettings(
        snapshot.exists() ? snapshot.data() : undefined,
      );
      const data: DocumentData = {
        targetDays: valid.targetDays ?? existing.targetDays,
        minSec: valid.minSec ?? existing.minSec,
        restWeekdays: valid.restWeekdays ?? existing.restWeekdays,
        modifiedAt: serverTimestamp(),
      };
      const merged: StreakSettings = {
        targetDays: data.targetDays as number,
        minSec: data.minSec as number,
        restWeekdays: data.restWeekdays as WeekStart[],
        best: existing.best,
      };

      // `best` belongs to `recordBest`; only the initial create seeds it, so a
      // concurrent record is never overwritten by a stale settings read.
      if (!snapshot.exists()) {
        data.best = STREAK_DEFAULTS.best;
      } else if (existing.best > 0 && existing.bestEndedOn !== undefined) {
        data.bestEndedOn = existing.bestEndedOn;
        merged.bestEndedOn = existing.bestEndedOn;
      }

      await setDoc(streakRef, data, { merge: true });

      return merged;
    } catch (err) {
      throw mapFirebaseError(err);
    }
  };

  const recordBest = async (
    streak: number,
    endedOn: string | null,
  ): Promise<boolean> => {
    try {
      if (!Number.isInteger(streak) || streak < 1 || !endedOn) {
        return false;
      }

      if (!DAY_KEY_RE.test(endedOn)) {
        return false;
      }

      const snapshot = await getDoc(streakRef);
      const existing = toSettings(
        snapshot.exists() ? snapshot.data() : undefined,
      );

      if (streak <= existing.best) {
        return false;
      }

      await setDoc(
        streakRef,
        {
          targetDays: existing.targetDays,
          minSec: existing.minSec,
          restWeekdays: existing.restWeekdays,
          best: streak,
          bestEndedOn: endedOn,
          modifiedAt: serverTimestamp(),
        },
        { merge: true },
      );

      return true;
    } catch (err) {
      throw mapFirebaseError(err);
    }
  };

  const resetBest = async (): Promise<void> => {
    try {
      await updateDoc(streakRef, {
        best: 0,
        bestEndedOn: deleteField(),
        modifiedAt: serverTimestamp(),
      });
    } catch (err) {
      throw mapFirebaseError(err);
    }
  };

  const subscribeDays = (
    fromKey: string,
    toKey: string,
    onChange: (days: DayTotals) => void,
    onError: (error: StreakError) => void,
  ): Unsubscribe => {
    return onSnapshot(
      query(
        daysRef,
        where(documentId(), ">=", fromKey),
        where(documentId(), "<=", toKey),
      ),
      (snapshot) => {
        const totals: DayTotals = new Map();

        for (const item of snapshot.docs) {
          const day = toDayTotals(item);

          totals.set(day.key, {
            totalSec: day.totalSec,
            sessionCount: day.sessionCount,
            ...(day.requiredSec === undefined
              ? {}
              : { requiredSec: day.requiredSec }),
          });
        }

        onChange(totals);
      },
      (err) => {
        onError(mapFirebaseError(err));
      },
    );
  };

  const rebuildDays = async (opts?: {
    fromKey?: string;
    toKey?: string;
    fillMissingDay?: boolean;
  }): Promise<{ checked: number; fixed: number }> => {
    const todayKey = zonedDayKey(new Date(), timezone);
    const fromKey =
      opts?.fromKey ?? addDaysToKey(todayKey, -STREAK_LIMITS.lookbackDays);
    const toKey = opts?.toKey ?? todayKey;
    const fillMissingDay = opts?.fillMissingDay === true;

    try {
      const settings = await getSettings();
      const sessionsRef = collection(db, "users", ownerId, "sessions");
      const from = startOfZonedDayKey(fromKey, timezone);
      const to = startOfZonedDayKey(addDaysToKey(toKey, 1), timezone);
      // The session converter derives `day` for legacy docs, so the repair
      // reads the raw docs to know which sessions actually lack the field.
      const sessionSnapshot = await getDocs(
        query(
          sessionsRef,
          where("deletedAt", "==", null),
          where("counted", "==", true),
          where("startedAt", ">=", Timestamp.fromDate(from)),
          where("startedAt", "<", Timestamp.fromDate(to)),
          // Matches the existing counted+deletedAt+startedAt index, reversed.
          orderBy("startedAt", "desc"),
        ),
      );

      const sums = new Map<
        string,
        { totalSec: number; sessionCount: number }
      >();
      const missingDay: Array<{ id: string; day: string }> = [];

      for (const item of sessionSnapshot.docs) {
        const data = item.data();
        const startedAt =
          data.startedAt instanceof Timestamp
            ? data.startedAt.toDate()
            : new Date(0);
        const stored = typeof data.day === "string" ? data.day : null;
        const day = stored ?? zonedDayKey(startedAt, timezone);

        if (!DAY_KEY_RE.test(day)) continue;

        const sec = typeof data.durationSec === "number" ? data.durationSec : 0;
        const current = sums.get(day) ?? { totalSec: 0, sessionCount: 0 };
        current.totalSec += sec;
        current.sessionCount += 1;
        sums.set(day, current);

        // A legacy doc that predates a required field (for example
        // `projectIds`) can never satisfy the update rules, so filling `day`
        // would fail for it. Skip those instead of aborting the whole repair.
        if (fillMissingDay && stored === null && isUpdatableSession(data)) {
          missingDay.push({ id: item.id, day });
        }
      }

      const daySnapshot = await getDocs(
        query(
          daysRef,
          where(documentId(), ">=", fromKey),
          where(documentId(), "<=", toKey),
        ),
      );
      const existing = new Map(
        daySnapshot.docs.map((item) => [item.id, item.data()]),
      );

      const keys = new Set<string>([...existing.keys(), ...sums.keys()]);
      let checked = 0;
      let fixed = 0;
      let batch = writeBatch(db);
      let pending = 0;

      const commitIfFull = async () => {
        if (pending >= BATCH_WRITE_LIMIT) {
          await batch.commit();
          batch = writeBatch(db);
          pending = 0;
        }
      };

      for (const key of keys) {
        if (!DAY_KEY_RE.test(key)) continue;

        checked += 1;

        const sum = sums.get(key) ?? { totalSec: 0, sessionCount: 0 };
        const current = existing.get(key);
        const currentTotal =
          typeof current?.totalSec === "number" ? current.totalSec : 0;
        const currentCount =
          typeof current?.sessionCount === "number" ? current.sessionCount : 0;

        if (
          current &&
          currentTotal === sum.totalSec &&
          currentCount === sum.sessionCount &&
          typeof current.requiredSec === "number"
        ) {
          continue;
        }

        fixed += 1;
        batch.set(doc(daysRef, key), {
          totalSec: sum.totalSec,
          sessionCount: sum.sessionCount,
          requiredSec:
            typeof current?.requiredSec === "number"
              ? current.requiredSec
              : settings.minSec,
          modifiedAt: serverTimestamp(),
        });
        pending += 1;
        await commitIfFull();
      }

      // Commit the day totals before touching sessions: a legacy session the
      // rules reject must not roll back a correct total.
      if (pending > 0) {
        await batch.commit();
      }

      if (fillMissingDay) {
        for (const item of missingDay) {
          try {
            await updateDoc(doc(sessionsRef, item.id), {
              day: item.day,
              modifiedAt: serverTimestamp(),
            });
            fixed += 1;
          } catch {
            // Leave the session alone; the day total above is still correct.
          }
        }
      }

      return { checked, fixed };
    } catch (err) {
      throw mapFirebaseError(err);
    }
  };

  return {
    getSettings,
    subscribeSettings,
    updateSettings,
    recordBest,
    resetBest,
    subscribeDays,
    rebuildDays,
  };
}
