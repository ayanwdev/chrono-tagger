const MAX_DURATION_SEC = 10_000 * 3_600;
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

export function formatClock(totalSec: number): string {
  const safeSec = Number.isFinite(totalSec)
    ? Math.max(0, Math.floor(totalSec))
    : 0;
  const hours = Math.floor(safeSec / 3_600);
  const minutes = Math.floor((safeSec % 3_600) / 60);
  const seconds = safeSec % 60;

  return [
    String(hours).padStart(2, "0"),
    String(minutes).padStart(2, "0"),
    String(seconds).padStart(2, "0"),
  ].join(":");
}

export function formatDuration(sec: number): string {
  const totalMinutes = Math.max(0, Math.floor(sec / 60));
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;

  if (hours > 0 && minutes > 0) {
    return `${hours}H ${minutes}M`;
  }

  if (hours > 0) {
    return `${hours}H`;
  }

  return `${minutes}M`;
}

export function formatHoursShort(sec: number): string {
  const safeSec = Number.isFinite(sec) ? Math.max(0, sec) : 0;

  if (safeSec < 3_600) {
    return `${Math.floor(safeSec / 60)}m`;
  }

  const hours = Math.round((safeSec / 3_600) * 10) / 10;

  return `${hours.toFixed(1).replace(/\.0$/, "")}h`;
}

export function parseDuration(input: string): number | null {
  const value = input.trim().toLowerCase().replace(/\s+/g, "");

  if (!value) {
    return null;
  }

  let seconds: number;

  const clock = /^(\d+):([0-5]\d)$/.exec(value);

  if (clock) {
    seconds = Number(clock[1]) * 3_600 + Number(clock[2]) * 60;
  } else {
    const units = /^(?:(\d+(?:\.\d+)?)h)?(?:(\d+(?:\.\d+)?)m)?$/.exec(value);

    if (!units || (units[1] === undefined && units[2] === undefined)) {
      return null;
    }

    const hours = units[1] === undefined ? 0 : Number(units[1]);
    const minutes = units[2] === undefined ? 0 : Number(units[2]);

    seconds = Math.round(hours * 3_600 + minutes * 60);
  }

  if (!Number.isFinite(seconds) || seconds < 1 || seconds > MAX_DURATION_SEC) {
    return null;
  }

  return seconds;
}

export function formatDateInTimezone(date: Date, timezone: string): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: timezone }).format(date);
}

export function relativeDays(
  deadline: string,
  timezone: string,
  now = new Date(),
): number | null {
  if (!DATE_RE.test(deadline)) {
    return null;
  }

  const today = formatDateInTimezone(now, timezone);
  const targetTime = Date.parse(`${deadline}T00:00:00Z`);
  const todayTime = Date.parse(`${today}T00:00:00Z`);

  if (!Number.isFinite(targetTime) || !Number.isFinite(todayTime)) {
    return null;
  }

  return Math.round((targetTime - todayTime) / 86_400_000);
}

export function formatDeadlineDate(deadline: string): string {
  if (!DATE_RE.test(deadline)) {
    return deadline;
  }

  const date = new Date(`${deadline}T00:00:00Z`);

  if (Number.isNaN(date.getTime())) {
    return deadline;
  }

  return new Intl.DateTimeFormat("en-US", {
    month: "long",
    day: "2-digit",
    year: "numeric",
    timeZone: "UTC",
  }).format(date);
}

export function formatRelativeTime(
  date: Date | null,
  now = Date.now(),
): string {
  if (!date) {
    return "NEVER";
  }

  const seconds = Math.max(0, Math.floor((now - date.getTime()) / 1000));

  if (seconds < 60) {
    return "JUST NOW";
  }

  if (seconds < 3_600) {
    return `${Math.floor(seconds / 60)}M AGO`;
  }

  if (seconds < 86_400) {
    return `${Math.floor(seconds / 3_600)}H AGO`;
  }

  if (seconds < 2_592_000) {
    return `${Math.floor(seconds / 86_400)}D AGO`;
  }

  return date
    .toLocaleDateString(undefined, {
      year: "numeric",
      month: "short",
      day: "numeric",
    })
    .toUpperCase();
}
