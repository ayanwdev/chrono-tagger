import { formatInTimeZone, fromZonedTime } from "date-fns-tz";

const DAY_KEY_RE = /^\d{4}-\d{2}-\d{2}$/;
const MINUTE_MS = 60_000;
const PROBE_MS = 12 * 3_600_000;

function pad(value: number): string {
  return String(value).padStart(2, "0");
}

/**
 * Milliseconds of the wall clock in `timezone` for `instant`, encoded as if the
 * wall time were UTC. `offset = wallMs - instantMs` (positive east of UTC).
 */
function wallClockMs(instant: Date, timezone: string): number {
  const formatted = formatInTimeZone(
    instant,
    timezone,
    "yyyy-MM-dd HH:mm:ss",
  ).replace(" ", "T");

  return Date.parse(`${formatted}Z`);
}

function zoneOffsetMs(instant: Date, timezone: string): number {
  return wallClockMs(instant, timezone) - instant.getTime();
}

/**
 * Builds a UTC `Date` from a wall-clock day and time in an IANA timezone.
 *
 * DST safe: every plausible UTC offset around the target is probed, and the
 * result is re-checked against the timezone's wall clock.
 * - Ambiguous times (fall back) resolve to the earlier instant.
 * - Nonexistent times (spring forward) move forward to the first valid minute.
 */
export function zonedWallTimeToDate(
  dayKey: string,
  hour: number,
  minute: number,
  timezone: string,
): Date {
  if (
    !DAY_KEY_RE.test(dayKey) ||
    !Number.isInteger(hour) ||
    !Number.isInteger(minute) ||
    hour < 0 ||
    hour > 23 ||
    minute < 0 ||
    minute > 59
  ) {
    return new Date(Number.NaN);
  }

  const wallTarget = Date.parse(`${dayKey}T${pad(hour)}:${pad(minute)}:00Z`);

  if (!Number.isFinite(wallTarget)) {
    return new Date(Number.NaN);
  }

  // The local wall time, encoded as UTC. `fromZonedTime` gives the usual
  // guess; probing both sides of the target covers both DST offsets.
  const guess = fromZonedTime(
    `${dayKey}T${pad(hour)}:${pad(minute)}:00`,
    timezone,
  );
  const offsets = new Set<number>([
    zoneOffsetMs(guess, timezone),
    zoneOffsetMs(new Date(wallTarget - PROBE_MS), timezone),
    zoneOffsetMs(new Date(wallTarget + PROBE_MS), timezone),
  ]);

  const matches: Date[] = [];
  let lowerBound: Date | null = null;

  for (const offset of offsets) {
    const candidate = new Date(wallTarget - offset);
    const actual = wallClockMs(candidate, timezone);

    if (actual === wallTarget) {
      matches.push(candidate);
    } else if (actual < wallTarget) {
      if (lowerBound === null || candidate.getTime() > lowerBound.getTime()) {
        lowerBound = candidate;
      }
    }
  }

  if (matches.length > 0) {
    return new Date(Math.min(...matches.map((date) => date.getTime())));
  }

  // Nonexistent wall time: walk forward from the last instant that was still
  // before the target until the wall clock reaches it (first valid minute).
  let cursor = lowerBound ?? guess;
  const limit = wallTarget + 24 * 3_600_000;

  while (wallClockMs(cursor, timezone) < wallTarget) {
    if (cursor.getTime() > limit) {
      break;
    }

    cursor = new Date(cursor.getTime() + MINUTE_MS);
  }

  return cursor;
}
