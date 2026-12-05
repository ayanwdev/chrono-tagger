export type TimeOfDay = {
  hour: number;
  minute: number;
};

const COLON_RE = /^(\d{1,2}):(\d{2})\s*([ap]m)?$/;
const HOUR_RE = /^(\d{1,2})\s*([ap]m)$/;
const COMPACT_RE = /^(\d{3,4})$/;

function to24Hour(hour: number, meridiem?: string): number | null {
  if (!meridiem) {
    return hour >= 0 && hour <= 23 ? hour : null;
  }

  if (hour < 1 || hour > 12) {
    return null;
  }

  if (meridiem === "am") {
    return hour === 12 ? 0 : hour;
  }

  return hour === 12 ? 12 : hour + 12;
}

/**
 * Accepts `22:45`, `10:45 pm`, `10pm`, `1045` and `10:45pm`.
 * Returns `null` for anything else (including bare hours like `10`).
 */
export function parseTimeOfDay(input: string): TimeOfDay | null {
  const value = input.trim().toLowerCase().replace(/\s+/g, " ");

  if (!value) {
    return null;
  }

  const colon = COLON_RE.exec(value);

  if (colon) {
    const hour = to24Hour(Number(colon[1]), colon[3]);
    const minute = Number(colon[2]);

    if (hour === null || minute > 59) {
      return null;
    }

    return { hour, minute };
  }

  const hourOnly = HOUR_RE.exec(value);

  if (hourOnly) {
    const hour = to24Hour(Number(hourOnly[1]), hourOnly[2]);

    return hour === null ? null : { hour, minute: 0 };
  }

  const compact = COMPACT_RE.exec(value);

  if (compact) {
    const digits = compact[1].padStart(4, "0");
    const hour = Number(digits.slice(0, 2));
    const minute = Number(digits.slice(2));

    if (hour > 23 || minute > 59) {
      return null;
    }

    return { hour, minute };
  }

  return null;
}

export function formatTimeOfDay({ hour, minute }: TimeOfDay): string {
  const safeHour = Math.min(23, Math.max(0, Math.floor(hour)));
  const safeMinute = Math.min(59, Math.max(0, Math.floor(minute)));
  const hour12 = safeHour % 12 === 0 ? 12 : safeHour % 12;
  const suffix = safeHour < 12 ? "AM" : "PM";

  return `${String(hour12).padStart(2, "0")}:${String(safeMinute).padStart(2, "0")} ${suffix}`;
}
