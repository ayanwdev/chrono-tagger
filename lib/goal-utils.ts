import { formatInTimeZone, fromZonedTime } from "date-fns-tz";
import { formatDuration } from "@/lib/format";

export type GoalPeriod = "primary" | "daily" | "weekly" | "monthly";
export type WeekStart = "mon" | "tue" | "wed" | "thu" | "fri" | "sat" | "sun";

export const GOAL_LIMITS = {
  maxGoals: 20,
  filterMax: 2,
  nameMax: 32,
  minTargetSec: 60,
  maxStreakDays: 365,
  maxTargetSec: {
    primary: 86400,
    daily: 86400,
    weekly: 604800,
    monthly: 2678400,
  },
  streakLookbackDays: 90,
} as const;

export type GoalProgress = {
  goalId: string;
  spentSec: number;
  targetSec: number;
  percent: number;
  remainingSec: number;
  met: boolean;
  start: Date;
  end: Date;
};

export type StreakResult = {
  streak: number;
  capped: boolean;
  todayMet: boolean;
};

type SessionFilters = {
  tagIds: string[];
  categoryIds: string[];
  bookIds: string[];
};

type ProgressSession = SessionFilters & {
  counted: boolean;
  startedAt: Date;
  durationSec: number;
};

type GoalLike = SessionFilters & {
  id: string;
  period: GoalPeriod;
  targetSec: number;
};

const WEEK_START_DAY: Record<WeekStart, number> = {
  sun: 0,
  mon: 1,
  tue: 2,
  wed: 3,
  thu: 4,
  fri: 5,
  sat: 6,
};

function dayParts(key: string): [number, number, number] {
  const [year, month, day] = key.split("-").map(Number);

  return [year, month, day];
}

function keyToUtcDate(key: string): Date {
  const [year, month, day] = dayParts(key);

  return new Date(Date.UTC(year, month - 1, day));
}

function monthStartKey(key: string): string {
  return `${key.slice(0, 7)}-01`;
}

function nextMonthStartKey(key: string): string {
  const [year, month] = dayParts(key);
  const date = new Date(Date.UTC(year, month, 1));

  return date.toISOString().slice(0, 10);
}

export function zonedDayKey(date: Date, timezone: string): string {
  return formatInTimeZone(date, timezone, "yyyy-MM-dd");
}

export function startOfZonedDayKey(key: string, timezone: string): Date {
  return fromZonedTime(`${key}T00:00:00`, timezone);
}

export function startOfZonedDay(date: Date, timezone: string): Date {
  return startOfZonedDayKey(zonedDayKey(date, timezone), timezone);
}

export function addDaysToKey(key: string, days: number): string {
  const date = keyToUtcDate(key);
  date.setUTCDate(date.getUTCDate() + days);

  return date.toISOString().slice(0, 10);
}

export function periodRange(
  period: GoalPeriod,
  now: Date,
  timezone: string,
  weekStart: WeekStart,
): { start: Date; end: Date } {
  const todayKey = zonedDayKey(now, timezone);

  if (period === "primary" || period === "daily") {
    return {
      start: startOfZonedDayKey(todayKey, timezone),
      end: startOfZonedDayKey(addDaysToKey(todayKey, 1), timezone),
    };
  }

  if (period === "weekly") {
    const weekday = keyToUtcDate(todayKey).getUTCDay();
    const startOffset = (weekday - WEEK_START_DAY[weekStart] + 7) % 7;
    const startKey = addDaysToKey(todayKey, -startOffset);

    return {
      start: startOfZonedDayKey(startKey, timezone),
      end: startOfZonedDayKey(addDaysToKey(startKey, 7), timezone),
    };
  }

  const startKey = monthStartKey(todayKey);

  return {
    start: startOfZonedDayKey(startKey, timezone),
    end: startOfZonedDayKey(nextMonthStartKey(startKey), timezone),
  };
}

export function sessionMatchesGoal(
  session: SessionFilters,
  goal: Pick<GoalLike, "period" | "tagIds" | "categoryIds" | "bookIds">,
): boolean {
  if (goal.period === "primary") {
    return true;
  }

  const types: Array<keyof SessionFilters> = [
    "tagIds",
    "categoryIds",
    "bookIds",
  ];

  for (const type of types) {
    const goalIds = goal[type];

    if (goalIds.length === 0) {
      continue;
    }

    const sessionIds = session[type];

    if (!goalIds.some((id) => sessionIds.includes(id))) {
      return false;
    }
  }

  return true;
}

export function goalProgress(
  goal: GoalLike,
  sessions: ProgressSession[],
  now: Date,
  timezone: string,
  weekStart: WeekStart,
): GoalProgress {
  const { start, end } = periodRange(goal.period, now, timezone, weekStart);
  const startMs = start.getTime();
  const endMs = end.getTime();
  let spentSec = 0;

  for (const session of sessions) {
    if (!session.counted) {
      continue;
    }

    const startedAtMs = session.startedAt.getTime();

    if (startedAtMs < startMs || startedAtMs >= endMs) {
      continue;
    }

    if (!sessionMatchesGoal(session, goal)) {
      continue;
    }

    spentSec += session.durationSec;
  }

  const percent = Math.floor((spentSec / goal.targetSec) * 100);

  return {
    goalId: goal.id,
    spentSec,
    targetSec: goal.targetSec,
    percent,
    remainingSec: Math.max(0, goal.targetSec - spentSec),
    met: spentSec >= goal.targetSec,
    start,
    end,
  };
}

export function dailyTotals(
  sessions: ProgressSession[],
  timezone: string,
): Map<string, number> {
  const totals = new Map<string, number>();

  for (const session of sessions) {
    if (!session.counted) {
      continue;
    }

    const key = zonedDayKey(session.startedAt, timezone);
    totals.set(key, (totals.get(key) ?? 0) + session.durationSec);
  }

  return totals;
}

export function computeStreak({
  totals,
  todaySpentSec,
  targetSec,
  todayKey,
  lookbackDays = GOAL_LIMITS.streakLookbackDays,
}: {
  totals: Map<string, number>;
  todaySpentSec: number;
  targetSec: number;
  todayKey: string;
  lookbackDays?: number;
}): StreakResult {
  let run = 0;

  for (let offset = 1; offset <= lookbackDays; offset += 1) {
    const key = addDaysToKey(todayKey, -offset);

    if ((totals.get(key) ?? 0) < targetSec) {
      break;
    }

    run += 1;
  }

  const todayMet = todaySpentSec >= targetSec;
  const capped = run >= lookbackDays;

  return {
    streak: run + (todayMet ? 1 : 0),
    capped,
    todayMet,
  };
}

export function autoGoalLabel(
  goal: Pick<GoalLike, "period" | "targetSec"> & { name?: string },
  itemNames: string[],
): string {
  const name = goal.name?.trim();

  if (name) {
    return name;
  }

  const items = itemNames.map((item) => item.trim()).filter(Boolean);
  const subject =
    goal.period === "primary"
      ? "PRIMARY"
      : items.length > 0
        ? items.join(" + ")
        : "GOAL";
  const period = goal.period === "primary" ? "DAILY" : goal.period;

  return `${subject} · ${period.toUpperCase()} ${formatDuration(goal.targetSec)}`;
}
