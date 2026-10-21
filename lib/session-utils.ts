import type { Tag } from "@/lib/managers/tag";

export const MIN_COUNTED_SEC = 60;
export const MAX_PAUSES = 200;

export type Pause = {
  start: Date;
  end: Date;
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
