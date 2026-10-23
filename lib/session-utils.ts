import type { Tag } from "@/lib/managers/tag";

export const MIN_COUNTED_SEC = 60;
export const MAX_PAUSES = 200;
export const MAX_SESSION_SEC = 86_400;
export const MAX_NOTE_LENGTH = 500;
export const FUTURE_SKEW_MS = 300_000;

export const SELECTION_LIMITS = { tags: 2, books: 4, projects: 2 } as const;

export type Pause = {
  start: Date;
  end: Date;
};

export type SessionTimesCheck =
  | { ok: true }
  | {
      ok: false;
      field: "startedAt" | "endedAt";
      message: string;
    };

type ComputedSessionTimes = {
  pauses: Pause[];
  pausedSec: number;
  durationSec: number;
};

type SessionTimesInput = {
  startedAtMs: number;
  endedAtMs: number;
  pauses: Pause[];
};

export function isCounted(durationSec: number): boolean {
  return durationSec >= MIN_COUNTED_SEC;
}

export function contributionSec(session: {
  counted: boolean;
  durationSec: number;
}): number {
  return session.counted ? session.durationSec : 0;
}

export function diffProjectContributions(
  before: Map<string, number>,
  after: Map<string, number>,
): Map<string, number> {
  const ids = new Set([...before.keys(), ...after.keys()]);
  const diff = new Map<string, number>();

  for (const id of ids) {
    const delta = (after.get(id) ?? 0) - (before.get(id) ?? 0);

    if (delta !== 0) {
      diff.set(id, delta);
    }
  }

  return diff;
}

export function checkSessionTimes({
  startedAt,
  endedAt,
  now,
}: {
  startedAt: Date;
  endedAt: Date;
  now: Date;
}): SessionTimesCheck {
  const startedAtMs =
    startedAt instanceof Date ? startedAt.getTime() : Number.NaN;
  const endedAtMs = endedAt instanceof Date ? endedAt.getTime() : Number.NaN;
  const nowMs = now instanceof Date ? now.getTime() : Date.now();

  if (!Number.isFinite(startedAtMs)) {
    return {
      ok: false,
      field: "startedAt",
      message: "Start time is invalid.",
    };
  }

  if (!Number.isFinite(endedAtMs)) {
    return {
      ok: false,
      field: "endedAt",
      message: "End time is invalid.",
    };
  }

  if (endedAtMs <= startedAtMs) {
    return {
      ok: false,
      field: "endedAt",
      message: "End time must be after start time.",
    };
  }

  if (endedAtMs > nowMs + FUTURE_SKEW_MS) {
    return {
      ok: false,
      field: "endedAt",
      message: "End time cannot be in the future.",
    };
  }

  if (endedAtMs - startedAtMs > MAX_SESSION_SEC * 1000) {
    return {
      ok: false,
      field: "endedAt",
      message: "A session cannot be longer than 24 hours.",
    };
  }

  return { ok: true };
}

export function sumPausesMs(pauses: Pause[]): number {
  return pauses.reduce((total, pause) => {
    const duration = pause.end.getTime() - pause.start.getTime();

    return total + (Number.isFinite(duration) ? Math.max(0, duration) : 0);
  }, 0);
}

export function normalizePauses(
  pauses: Pause[],
  startedAtMs: number,
  endedAtMs: number,
): Pause[] {
  const clamped = pauses
    .map((pause) => ({
      start: Math.max(pause.start.getTime(), startedAtMs),
      end: Math.min(pause.end.getTime(), endedAtMs),
    }))
    .filter(
      (pause) =>
        Number.isFinite(pause.start) &&
        Number.isFinite(pause.end) &&
        pause.end > pause.start,
    )
    .sort((a, b) => a.start - b.start);

  const merged: Array<{ start: number; end: number }> = [];

  for (const pause of clamped) {
    const last = merged[merged.length - 1];

    if (last && pause.start <= last.end) {
      last.end = Math.max(last.end, pause.end);
    } else {
      merged.push({ ...pause });
    }
  }

  return merged.map((pause) => ({
    start: new Date(pause.start),
    end: new Date(pause.end),
  }));
}

export function computeSessionTimes({
  startedAtMs,
  endedAtMs,
  pauses,
}: SessionTimesInput): ComputedSessionTimes {
  const normalized = normalizePauses(pauses, startedAtMs, endedAtMs);
  const pausedMs = sumPausesMs(normalized);

  return {
    pauses: normalized,
    pausedSec: Math.floor(pausedMs / 1000),
    durationSec: Math.max(
      0,
      Math.floor((endedAtMs - startedAtMs - pausedMs) / 1000),
    ),
  };
}

export function snapshotCategoryIds(
  tags: Array<Pick<Tag, "categoryId">>,
): string[] {
  const seen = new Set<string>();
  const categoryIds: string[] = [];

  for (const tag of tags) {
    if (!tag.categoryId || seen.has(tag.categoryId)) {
      continue;
    }

    seen.add(tag.categoryId);
    categoryIds.push(tag.categoryId);
  }

  return categoryIds;
}

export function pickBillingRate(
  tags: Array<Pick<Tag, "billable" | "billingRate">>,
): number | undefined {
  let highest: number | undefined;

  for (const tag of tags) {
    if (!tag.billable || typeof tag.billingRate !== "number") {
      continue;
    }

    if (highest === undefined || tag.billingRate > highest) {
      highest = tag.billingRate;
    }
  }

  return highest;
}
