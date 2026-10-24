"use client";

import { doc, onSnapshot } from "firebase/firestore";
import { useCallback, useEffect, useMemo, useState } from "react";
import { useAuth } from "@/components/auth-provider";
import { db } from "@/lib/firebase";
import {
  GOAL_LIMITS,
  addDaysToKey,
  computeStreak,
  dailyTotals,
  goalProgress,
  periodRange,
  startOfZonedDayKey,
  zonedDayKey,
  type GoalProgress,
  type WeekStart,
} from "@/lib/goal-utils";
import { createGoalManager, GoalError, type Goal } from "@/lib/managers/goal";
import {
  createSessionManager,
  type Session,
  type SessionError,
} from "@/lib/managers/session";

export type GoalWithProgress = {
  goal: Goal;
  progress: GoalProgress;
};

export type PrimaryProgress = GoalWithProgress & {
  streak: number | null;
  streakCapped: boolean | null;
  todayMet: boolean | null;
};

export type UseGoalProgressOptions = {
  streak?: boolean;
};

export type GoalProgressStatus = "loading" | "ready" | "error";

export type GoalProgressError = GoalError | SessionError;

type Profile = {
  timezone: string;
  weekStart: WeekStart;
};

type ProfileState = {
  uid: string;
  profile: Profile | null;
  error: GoalError | null;
};

type GoalsState = {
  uid: string;
  goals: Goal[];
};

type SessionState = {
  fromMs: number;
  sessions: Session[];
};

type StreakState = {
  dayKey: string;
  totals: Map<string, number>;
};

const WEEK_STARTS: WeekStart[] = [
  "mon",
  "tue",
  "wed",
  "thu",
  "fri",
  "sat",
  "sun",
];

const EMPTY_TOTALS = new Map<string, number>();
const EMPTY_SESSIONS: Session[] = [];

function isValidTimezone(timezone: string): boolean {
  try {
    new Intl.DateTimeFormat("en-CA", { timeZone: timezone });
    return true;
  } catch {
    return false;
  }
}

function isWeekStart(value: unknown): value is WeekStart {
  return typeof value === "string" && WEEK_STARTS.includes(value as WeekStart);
}

// The GoalProgressProvider owns the single instance of this hook; do not call
// it once per page.
export function useGoalProgress({
  streak = false,
}: UseGoalProgressOptions = {}) {
  const { user } = useAuth();
  const uid = user?.uid ?? null;

  const goalManager = useMemo(
    () => (uid ? createGoalManager(uid) : null),
    [uid],
  );
  const sessionManager = useMemo(
    () => (uid ? createSessionManager(uid) : null),
    [uid],
  );

  const [profileState, setProfileState] = useState<ProfileState | null>(null);
  const [goalsState, setGoalsState] = useState<GoalsState | null>(null);
  const [sessionState, setSessionState] = useState<SessionState | null>(null);
  const [streakState, setStreakState] = useState<StreakState | null>(null);
  const [listenerError, setListenerError] = useState<GoalProgressError | null>(
    null,
  );
  const [now, setNow] = useState(() => new Date(0));
  const [version, setVersion] = useState(0);

  useEffect(() => {
    if (!uid) {
      return;
    }

    return onSnapshot(
      doc(db, "users", uid),
      (snapshot) => {
        if (!snapshot.exists()) {
          setProfileState({
            uid,
            profile: null,
            error: new GoalError("not-found", "Profile not found."),
          });
          return;
        }

        const data = snapshot.data();
        const timezone = data.timezone;
        const weekStart = data.weekStart;

        if (
          typeof timezone !== "string" ||
          !isValidTimezone(timezone) ||
          !isWeekStart(weekStart)
        ) {
          setProfileState({
            uid,
            profile: null,
            error: new GoalError("validation", "Could not load your profile."),
          });
          return;
        }

        setProfileState({
          uid,
          profile: { timezone, weekStart },
          error: null,
        });
      },
      () => {
        setProfileState({
          uid,
          profile: null,
          error: new GoalError("network", "Could not load your profile."),
        });
      },
    );
  }, [uid, version]);

  useEffect(() => {
    if (!goalManager || !uid) {
      return;
    }

    let active = true;

    const unsubscribe = goalManager.subscribeGoals(
      (next) => {
        if (!active) return;
        setGoalsState({ uid, goals: next });
        setListenerError(null);
      },
      (error) => {
        if (!active) return;
        setListenerError(error);
      },
    );

    return () => {
      active = false;
      unsubscribe();
    };
  }, [goalManager, uid, version]);

  const profile = profileState?.uid === uid ? profileState.profile : null;
  const profileError = profileState?.uid === uid ? profileState.error : null;
  const goals = goalsState?.uid === uid ? goalsState.goals : null;
  const timezone = profile?.timezone ?? null;
  const weekStart = profile?.weekStart ?? null;
  const dayKey = timezone === null ? null : zonedDayKey(now, timezone);

  const goalsKey = useMemo(
    () => (goals ?? []).map((goal) => `${goal.id}:${goal.period}`).join("|"),
    [goals],
  );

  const liveFromMs = useMemo(() => {
    if (
      now.getTime() === 0 ||
      timezone === null ||
      weekStart === null ||
      goalsKey.length === 0
    ) {
      return null;
    }

    let earliest: number | null = null;

    for (const goal of goals ?? []) {
      const { start } = periodRange(goal.period, now, timezone, weekStart);
      const startMs = start.getTime();

      if (earliest === null || startMs < earliest) {
        earliest = startMs;
      }
    }

    return earliest;
  }, [timezone, weekStart, goalsKey, goals, now]);

  useEffect(() => {
    if (!sessionManager || liveFromMs === null) {
      return;
    }

    let active = true;

    const unsubscribe = sessionManager.subscribeSessions(
      { from: new Date(liveFromMs), countedOnly: true },
      (next) => {
        if (!active) return;
        setSessionState({ fromMs: liveFromMs, sessions: next });
        setListenerError(null);
      },
      (error) => {
        if (!active) return;
        setListenerError(error);
      },
    );

    return () => {
      active = false;
      unsubscribe();
    };
  }, [sessionManager, liveFromMs, version]);

  const liveSessions =
    liveFromMs !== null && sessionState?.fromMs === liveFromMs
      ? sessionState.sessions
      : null;
  const sessions = liveSessions ?? EMPTY_SESSIONS;
  const sessionsLoaded =
    liveFromMs === null
      ? goals !== null && goals.length === 0
      : liveSessions !== null;

  const primaryExists =
    goals?.some((goal) => goal.period === "primary") ?? false;

  useEffect(() => {
    if (!streak) {
      return;
    }

    if (!sessionManager || timezone === null || dayKey === null) {
      return;
    }

    if (!primaryExists) {
      return;
    }

    let active = true;
    const fromKey = addDaysToKey(dayKey, -GOAL_LIMITS.streakLookbackDays);
    const from = startOfZonedDayKey(fromKey, timezone);
    const to = startOfZonedDayKey(dayKey, timezone);

    sessionManager
      .listSessionsInRange({ from, to, countedOnly: true })
      .then(({ sessions: history }) => {
        if (!active) return;
        setStreakState({
          dayKey,
          totals: dailyTotals(history, timezone),
        });
        setListenerError(null);
      })
      .catch((error: unknown) => {
        if (!active) return;
        setListenerError(
          error instanceof GoalError
            ? error
            : new GoalError("unknown", "Could not load your streak."),
        );
      });

    return () => {
      active = false;
    };
  }, [streak, sessionManager, timezone, dayKey, primaryExists, version]);

  const streakForDay = streakState?.dayKey === dayKey ? streakState : null;
  const streakTotals =
    streak && primaryExists
      ? (streakForDay?.totals ?? EMPTY_TOTALS)
      : EMPTY_TOTALS;
  const streakLoaded = !streak || !primaryExists || streakForDay !== null;

  useEffect(() => {
    if (timezone === null || weekStart === null || dayKey === null) {
      return;
    }

    let timer: number | null = null;

    const update = () => {
      setNow(new Date());
    };

    const schedule = () => {
      if (timer !== null) {
        window.clearTimeout(timer);
      }

      const { end } = periodRange("primary", new Date(), timezone, weekStart);
      const delay = Math.max(1000, end.getTime() - Date.now() + 1000);

      timer = window.setTimeout(() => {
        update();
        schedule();
      }, delay);
    };

    const onVisibilityChange = () => {
      if (document.visibilityState === "visible") {
        update();
      }
    };

    update();
    schedule();
    document.addEventListener("visibilitychange", onVisibilityChange);

    return () => {
      if (timer !== null) {
        window.clearTimeout(timer);
      }

      document.removeEventListener("visibilitychange", onVisibilityChange);
    };
  }, [timezone, weekStart, dayKey]);

  const retry = useCallback(() => {
    setProfileState(null);
    setGoalsState(null);
    setSessionState(null);
    setStreakState(null);
    setListenerError(null);
    setNow(new Date());
    setVersion((current) => current + 1);
  }, []);

  const regularGoals = useMemo(
    () => (goals ?? []).filter((goal) => goal.period !== "primary"),
    [goals],
  );

  const goalsWithProgress = useMemo<GoalWithProgress[]>(() => {
    if (timezone === null || weekStart === null) {
      return [];
    }

    return regularGoals.map((goal) => ({
      goal,
      progress: goalProgress(goal, sessions, now, timezone, weekStart),
    }));
  }, [regularGoals, sessions, now, timezone, weekStart]);

  const primaryGoal =
    (goals ?? []).find((goal) => goal.period === "primary") ?? null;

  const primary = useMemo<PrimaryProgress | null>(() => {
    if (
      !primaryGoal ||
      timezone === null ||
      weekStart === null ||
      dayKey === null
    ) {
      return null;
    }

    const progress = goalProgress(
      primaryGoal,
      sessions,
      now,
      timezone,
      weekStart,
    );
    const todaySpentSec = dailyTotals(sessions, timezone).get(dayKey) ?? 0;
    const streakResult = streak
      ? computeStreak({
          totals: streakTotals,
          todaySpentSec,
          targetSec: primaryGoal.targetSec,
          todayKey: dayKey,
          lookbackDays: GOAL_LIMITS.streakLookbackDays,
        })
      : null;

    return {
      goal: primaryGoal,
      progress,
      streak: streakResult?.streak ?? null,
      streakCapped: streakResult?.capped ?? null,
      todayMet: streakResult?.todayMet ?? null,
    };
  }, [
    primaryGoal,
    sessions,
    now,
    timezone,
    weekStart,
    dayKey,
    streakTotals,
    streak,
  ]);

  const goalsReady =
    goals !== null &&
    (goals.length === 0 || sessionsLoaded) &&
    (!primaryExists || streakLoaded);
  const error = listenerError ?? profileError;
  const status: GoalProgressStatus =
    error !== null
      ? "error"
      : uid !== null && profile !== null && goalsReady
        ? "ready"
        : "loading";

  return {
    status,
    goals: status === "ready" ? goalsWithProgress : [],
    primary: status === "ready" ? primary : null,
    error,
    retry,
  };
}
